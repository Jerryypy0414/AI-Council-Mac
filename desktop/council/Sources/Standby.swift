import Foundation

// A seated client is a real subprocess. It starts in an empty private folder
// and receives no text until the user asks for an assignment or starts a meeting.
// A fresh process is used for project edits to keep the folder grant separate.
@MainActor
final class Standby {
    let agent:Agent
    let job:Job
    private let pipe:Pipe
    private let work:Task<Answer,Error>
    private var sent=false
    private var finished=false
    var live:Bool { job.running && !sent && !finished }
    init(agent:Agent,arguments:[String]) {
        self.agent=agent
        let child=Job(), stream=Pipe()
        job=child;pipe=stream
        work=Task {
            let (out,err,code)=try await child.command(agent,args:arguments,timeout:1800,feed:stream)
            return try agent.parse(out,diagnostic:err,status:code,pid:child.childPID)
        }
        let task=work
        Task { [weak self] in
            _ = await task.result
            self?.finished=true
        }
    }
    func started() async throws -> Bool {
        for _ in 0..<120 {
            if finished { return false }
            if job.running {
                try await Task.sleep(nanoseconds:240_000_000)
                return job.running && !finished
            }
            try await Task.sleep(nanoseconds:25_000_000)
        }
        return false
    }
    func stop(){
        job.cancel()
        work.cancel()
        try? pipe.fileHandleForWriting.close()
    }
    func request(_ prompt:String) async throws -> Answer {
        guard live else { throw Failure("The waiting client closed. Retry to start a new one.") }
        guard prompt.utf8.count<=180_000 else {stop();throw Failure("Shorten the agenda or reference material.")}
        sent=true
        let bytes=Data(try agent.inputText(prompt).utf8)
        let to=pipe.fileHandleForWriting
        let task=work
        let child=job
        let deadline=Task { try await Task.sleep(nanoseconds:420_000_000_000);child.cancel("The agent timed out.") }
        defer {deadline.cancel()}
        return try await withTaskCancellationHandler(operation:{
            do {
                try Task.checkCancellation()
                try await Task.detached {
                    defer {try? to.close()}
                    try to.write(contentsOf:bytes)
                }.value
                return try await task.value
            } catch {
                child.cancel()
                throw error
            }
        },onCancel:{child.cancel();task.cancel()})
    }
}

@MainActor
final class AgentPool {
    private var seats=[String:Standby]()
    private var active=[UUID:(Agent,Job,String)]()
    func activity()->[Object] {
        let waiting=seats.values.map{($0.agent,$0.job,"Waiting for input")}
        return (waiting+Array(active.values)).compactMap {agent,job,stage in
            guard let pid=job.livePID else {return nil}
            return ["id":agent.id,"name":agent.label,"client":agent.executable?.lastPathComponent ?? agent.command,"pid":Int(pid),
                    "model":agent.openCodeProfile?.upstreamModel ?? agent.choice,"effort":agent.effort,"stage":stage,"executable":agent.executable?.path ?? agent.command] as Object
        }
    }
    func start(_ id:String, options:Object=[:]) async throws -> String {
        guard let known=Agent.directory.first(where:{$0.id==id}),known.executable != nil else {
            throw Failure("The local agent is not installed.")
        }
        let agent=try known.configured(options)
        if let prior=seats[id],prior.live,prior.agent.choice==agent.choice,prior.agent.effort==agent.effort{return "ready"}
        release(id)
        if agent.protocolArguments != nil {
            // ACP tools need not implement --version. Wait to open a session
            // until the user requests a model list or sends the first prompt.
            return "onDemand"
        }
        guard let args=try agent.standbyArgs() else {
            // Some clients accept only a command-line prompt. Check the actual
            // executable and launch their task session on the first request.
            let (_,_,code)=try await Job().command(agent,args:["--version"],timeout:14)
            guard code==0 else {throw Failure("Could not start \(agent.label).")}
            return "onDemand"
        }
        let seat=Standby(agent:agent,arguments:args)
        seats[id]=seat
        do {
            let ok=try await seat.started()
            try Task.checkCancellation()
            guard seats[id]===seat else {throw CancellationError()}
            if ok {return "ready"}
            release(id)
            return "onDemand"
        }catch{
            if seats[id]===seat{release(id)}
            throw error
        }
    }
    func status()->[String] {seats.compactMap{$0.value.live ? $0.key : nil}}
    func release(_ id:String){seats.removeValue(forKey:id)?.stop()}
    func clear(){
        for s in seats.values{s.stop()}
        for (_,job,_) in active.values{job.cancel()}
        active.removeAll()
        seats.removeAll()
    }
    func run(_ agent:Agent, prompt:String, folder:URL?, useStandby:Bool) async throws -> Answer {
        let id=UUID()
        defer{active.removeValue(forKey:id)}
        if useStandby,folder==nil,let seat=seats.removeValue(forKey:agent.id) {
            if seat.live && seat.agent.choice==agent.choice && seat.agent.effort==agent.effort {
                active[id]=(agent,seat.job,"Responding")
                return try await seat.request(prompt)
            }
            seat.stop()
        }
        let job=Job()
        active[id]=(agent,job,folder != nil ? "Working in project" : useStandby ? "Responding" : "Running")
        return try await job.call(agent,prompt:prompt,folder:folder)
    }
}
