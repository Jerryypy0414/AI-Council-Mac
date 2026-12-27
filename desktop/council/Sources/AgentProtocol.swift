import Foundation
import Darwin

// A session belongs to one request. Selecting an option is session-scoped,
// never a rewrite of a user's CLI profile or a handoff of another seat's key.
struct AgentExchange {
    let menu:ModelMenu
    var answer:Answer?=nil
    func reply() throws -> Answer {
        guard let answer else {throw Failure("The client did not complete this turn.")}
        return answer
    }
}

struct ClientOptions {
    var options=[Object]()
    var models=Object()
    var modes=Object()
    init(_ result:Object) {
        options=result.list("configOptions")
        models=result.object("models")
        modes=result.object("modes")
    }
    mutating func merge(_ result:Object) {
        if result["configOptions"] != nil {options=result.list("configOptions")}
        if result["models"] != nil {models=result.object("models")}
        if result["modes"] != nil {modes=result.object("modes")}
    }
    func option(_ keys:[String])->Object? {
        options.first{row in
            (row.string("type")=="select" || row.string("type").isEmpty)
                && (keys.contains(row.string("category")) || keys.contains(row.string("id")))
        }
    }
    static func entries(_ option:Object)->[Object] {
        option.list("options").flatMap { $0["options"] != nil ? $0.list("options") : [$0] }
    }
    var model:Object? {option(["model"])}
    var effort:Object? {option(["thought_level","reasoning_effort","reasoningEffort","effort","thinking_level"])}
    var current:String {
        let id=model?.string("currentValue") ?? ""
        return ClientProfile.field(id.isEmpty ? models.string("currentModelId") : id)
    }
    func menu(_ agent:Agent)->ModelMenu {
        var menu=ModelMenu()
        menu.add(ModelMenu.automatic)
        menu.source="Reported by client"
        menu.current=current
        if let model {
            for item in Self.entries(model) {menu.add(item.string("value"),item.string("name"))}
        }else{
            for item in models.list("availableModels") {menu.add(item.string("modelId"),item.string("name"))}
        }
        if let effort {
            let valid=Self.entries(effort).map{$0.string("value")}.filter(ModelMenu.levels.contains)
            if !valid.isEmpty {
                // Never infer one model's effort options from a different model.
                if agent.choice==ModelMenu.automatic {menu.efforts[ModelMenu.automatic]=valid}
                if !current.isEmpty {menu.efforts[current]=valid}
                if valid.contains(effort.string("currentValue")){menu.effort=effort.string("currentValue")}
            }
        }
        if menu.current.isEmpty {menu.current=ModelMenu.local(agent).current}
        if agent.choice != ModelMenu.automatic {menu.current=ModelMenu.local(agent).current}
        menu.finish()
        return menu
    }
}

// File access through the ACP bridge is available only for the one approved
// execution directory. Never grant a persistent permission or start a shell.
struct ProjectScope {
    let root:URL
    init(_ folder:URL){root=folder.resolvingSymlinksInPath().standardizedFileURL}
    func local(_ path:String)->URL? {
        guard !path.isEmpty,!path.contains("\0"),!path.hasPrefix("~"),!path.contains("://"),
              !path.split(separator:"/").contains("..") else{return nil}
        let file=path.hasPrefix("/") ? URL(fileURLWithPath:path) : root.appendingPathComponent(path)
        // macOS returns /private/var from getcwd() while Foundation may
        // represent the same project via /var. Normalize only this OS alias.
        var parts=file.standardizedFileURL.pathComponents
        let base=root.pathComponents
        if root.path.hasPrefix("/var/") && parts.starts(with:["/","private","var"]) {parts.remove(at:1)}
        guard parts.count>base.count,parts.starts(with:base) else{return nil}
        var url=root
        for component in parts.dropFirst(base.count) {
            guard ![".git",".ssh",".gnupg",".aws",".env",".npmrc",".netrc"].contains(component.lowercased()) else{return nil}
            url.appendPathComponent(component)
            if (try? FileManager.default.destinationOfSymbolicLink(atPath:url.path)) != nil {return nil}
        }
        guard url.resolvingSymlinksInPath().path.hasPrefix(root.path+"/") else{return nil}
        return url
    }
    func permission(_ call:Object,client:String)->Bool {
        let kind=call.string("kind")
        // Kimi Code omits kind for its native file tools. Accept only the
        // exact built-in operation and the concrete, in-project locations.
        let kimiFile=client=="kimi" && kind.isEmpty && ["Write","Read","StrReplaceFile"].contains(call.string("title"))
        guard kimiFile || ["read","edit"].contains(kind) else{return false}
        let locations=call.list("locations")
        return !locations.isEmpty && locations.allSatisfy{local($0.string("path")) != nil}
    }
    // Stage beside the destination and commit with a single rename. Walk
    // directories using file descriptors so a path cannot follow a swapped link.
    private func withParent<T>(_ file:URL,create:Bool,_ body:(Int32,String)->T?)->T? {
        let parts=file.pathComponents.dropFirst(root.pathComponents.count)
        guard let last=parts.last else{return nil}
        var fd=open(root.path,O_DIRECTORY|O_RDONLY|O_CLOEXEC|O_NOFOLLOW)
        guard fd>=0 else{return nil}
        defer{Darwin.close(fd)}
        for component in parts.dropLast(){
            var child=openat(fd,component,O_DIRECTORY|O_RDONLY|O_CLOEXEC|O_NOFOLLOW)
            if child<0,create,errno==ENOENT,mkdirat(fd,component,0o755)==0{
                child=openat(fd,component,O_DIRECTORY|O_RDONLY|O_CLOEXEC|O_NOFOLLOW)
            }
            guard child>=0 else{return nil}
            Darwin.close(fd)
            fd=child
        }
        return body(fd,last)
    }
    private func save(_ bytes:Data,to file:URL)->Bool {
        withParent(file,create:true) { fd,name -> Bool? in
            var before=stat()
            let exists=fstatat(fd,name,&before,AT_SYMLINK_NOFOLLOW)==0
            if exists {
                guard (before.st_mode & S_IFMT)==S_IFREG else{return false}
            }else if errno != ENOENT{return false}
            let staged=".council-"+UUID().uuidString
            let target=openat(fd,staged,O_WRONLY|O_CREAT|O_EXCL|O_CLOEXEC|O_NOFOLLOW,0o600)
            guard target>=0 else{return false}
            let handle=FileHandle(fileDescriptor:target,closeOnDealloc:true)
            defer{try? handle.close();unlinkat(fd,staged,0)}
            do {
                try handle.write(contentsOf:bytes)
                if exists && fchmod(target,before.st_mode & 0o777) != 0{return false}
                try handle.synchronize()
                return renameat(fd,staged,fd,name)==0
            }catch{return false}
        } ?? false
    }
    private func read(_ file:URL)->String? {
        withParent(file,create:false){fd,name in
            let source=openat(fd,name,O_RDONLY|O_NOFOLLOW|O_CLOEXEC|O_NONBLOCK)
            guard source>=0 else{return nil}
            let handle=FileHandle(fileDescriptor:source,closeOnDealloc:true)
            defer{try? handle.close()}
            var info=stat()
            guard fstat(source,&info)==0,(info.st_mode & S_IFMT)==S_IFREG,info.st_size<=1_000_000 else{return nil}
            if info.st_size==0{return ""}
            guard let bytes=try? handle.read(upToCount:1_000_001),bytes.count<=1_000_000 else{return nil}
            return String(data:bytes,encoding:.utf8)
        }
    }
    func file(_ method:String,params:Object)->Object? {
        guard let url=local(params.string("path")) else{return nil}
        if method=="fs/read_text_file" {
            guard let value=read(url) else{return nil}
            if params["line"] != nil || params["limit"] != nil {
                let start=max(1,params.number("line"))-1
                let lines=value.split(separator:"\n",omittingEmptySubsequences:false)
                let limit=params["limit"]==nil ? lines.count : max(0,params.number("limit"))
                return ["content":lines.dropFirst(start).prefix(limit).joined(separator:"\n")]
            }
            return ["content":value]
        }
        guard method=="fs/write_text_file",let content=params["content"] as? String,content.utf8.count<=2_000_000 else{return nil}
        var data=Data(content.utf8)
        if params.object("_meta").flag("bom") && !content.hasPrefix("\u{FEFF}"){data.insert(contentsOf:[0xef,0xbb,0xbf],at:0)}
        return save(data,to:url) ? [:] : nil
    }
}

private final class AgentSession {
    let agent:Agent
    let work:URL
    let project:ProjectScope?
    let fromClient:FileHandle
    let toClient:FileHandle
    let pid:Int32
    let running:()->Bool
    var buffer=Data()
    var total=0
    var nextID=0
    var session=""
    var options=ClientOptions([:])
    var active=false
    var message=""
    var refusedFiles=Set<String>()
    var writtenFiles=Set<String>()
    var denied=false
    init(_ agent:Agent,dir:URL,folder:URL?,input:FileHandle,output:FileHandle,pid:Int32,running:@escaping ()->Bool) {
        self.agent=agent;work=dir;project=folder.map(ProjectScope.init)
        fromClient=output;toClient=input;self.pid=pid;self.running=running
    }
    private func write(_ event:Object) throws {
        let data=try JSONSerialization.data(withJSONObject:event,options:[.withoutEscapingSlashes])+Data([10])
        try toClient.write(contentsOf:data)
    }
    private func read() throws -> Object {
        while true {
            if let end=buffer.firstIndex(of:10) {
                let data=buffer[..<end]
                buffer.removeSubrange(...end)
                guard !data.isEmpty,let packet=try? JSONSerialization.jsonObject(with:data) as? Object,
                      packet.string("jsonrpc")=="2.0" else {continue}
                return packet
            }
            guard running() else {break}
            var descriptor=pollfd(fd:fromClient.fileDescriptor,events:Int16(POLLIN|POLLHUP),revents:0)
            let ready=Darwin.poll(&descriptor,1,200)
            if ready==0 || (ready<0 && errno==EINTR){continue}
            guard ready>0 else{break}
            var bytes=[UInt8](repeating:0,count:32768)
            let n=bytes.withUnsafeMutableBytes{Darwin.read(descriptor.fd,$0.baseAddress,$0.count)}
            guard n>0 else{break}
            total+=n
            guard total<=24_000_000,buffer.count<8_000_000 else{throw Failure("The agent response exceeded the size limit.")}
            buffer.append(contentsOf:bytes.prefix(n))
        }
        throw Failure("\(agent.label) closed its ACP connection. Check the installed client version and sign-in.")
    }
    private func respond(_ event:Object) throws {
        let method=event.string("method"),params=event.object("params")
        let matches = !session.isEmpty && params.string("sessionId")==session
        if method=="session/update" && matches {
            let update=params.object("update")
            switch update.string("sessionUpdate") {
            case "config_option_update": options.merge(update)
            case "agent_message_chunk" where active:
                let content=update.object("content")
                if content.string("type")=="text" {message+=content.string("text")}
            default:break
            }
        }
        guard let id=event["id"] else{return}
        var answer:Object=["jsonrpc":"2.0","id":id]
        if method=="session/request_permission" {
            let allow=active && matches && project?.permission(params.object("toolCall"),client:agent.id)==true
            let options=params.list("options")
            let granted=allow ? options.first{$0.string("kind")=="allow_once"} : nil
            let selected=granted ?? options.first{$0.string("kind")=="reject_once"}
            if granted==nil {denied=true}
            if let selected,!selected.string("optionId").isEmpty {
                answer["result"]=["outcome":["outcome":"selected","optionId":selected.string("optionId")]]
            }else{answer["result"]=["outcome":["outcome":"cancelled"]]}
        }else if active,matches,let result=project?.file(method,params:params) {
            if method=="fs/write_text_file" {
                refusedFiles.remove(params.string("path"))
                writtenFiles.insert(params.string("path"))
            }
            answer["result"]=result
        }else{
            if active && matches && method=="fs/write_text_file"{refusedFiles.insert(params.string("path"))}
            answer["error"]=["code":-32601,"message":"This operation is unavailable for this session."] as Object
        }
        try write(answer)
    }
    private func request(_ method:String,_ params:Object) throws -> Object {
        nextID+=1
        try write(["jsonrpc":"2.0","id":nextID,"method":method,"params":params])
        while true {
            let frame=try read()
            if !frame.string("method").isEmpty {try respond(frame);continue}
            guard frame.number("id")==nextID else{continue}
            if let error=frame["error"] as? Object {
                let info=error.string("message").lowercased()
                if error.number("code")==(-32000) || ["login","log in","authenticat","sign in","unauthoriz","credential","401"].contains(where:info.contains) {
                    throw Failure("Sign in to \(agent.label) in its own app or CLI, then retry.")
                }
                if ["quota","rate limit","429","balance"].contains(where:info.contains){
                    throw Failure("\(agent.label) is at its usage limit. Check its plan and try again later.")
                }
                if method.hasPrefix("session/set") {throw Failure("The client declined this selection. Refresh its models or choose Client default.")}
                throw Failure("\(agent.label) rejected \(method) (ACP \(error.number("code"))). Check its configuration.")
            }
            guard let result=frame["result"] as? Object else{throw Failure("Invalid reply from the local agent.")}
            return result
        }
    }
    private func set(_ option:Object,to value:String) throws {
        let id=option.string("id")
        guard !id.isEmpty,ClientOptions.entries(option).contains(where:{$0.string("value")==value})
            else {throw Failure("The client did not list this selection. Refresh its models or choose Client default.")}
        if option.string("currentValue")==value {return}
        let reply=try request("session/set_config_option",["sessionId":session,"configId":id,"value":value])
        options.merge(reply)
        if let row=options.options.first(where:{$0.string("id")==id}),!row.string("currentValue").isEmpty,
           row.string("currentValue") != value {
            throw Failure("The client did not confirm this selection. No message was sent.")
        }
    }
    private func planMode() throws {
        let preferred=["plan","read-only","read_only","readonly","ask"]
        if let mode=options.option(["mode"]) {
            let ids=ClientOptions.entries(mode).map{$0.string("value")}
            if let choice=preferred.first(where:ids.contains) {try set(mode,to:choice)}
        }else{
            let ids=options.modes.list("availableModes").map{$0.string("id")}
            if let id=preferred.first(where:ids.contains),id != options.modes.string("currentModeId") {
                let result=try request("session/set_mode",["sessionId":session,"modeId":id])
                options.merge(result)
            }
        }
    }
    private func selectModel() throws {
        if agent.choice != ModelMenu.automatic {
            if let model=options.model {
                try set(model,to:agent.choice)
            }else{
                guard options.models.list("availableModels").contains(where:{$0.string("modelId")==agent.choice}) else{
                    throw Failure("The client did not list this model. Refresh its models or choose Client default.")
                }
                if agent.choice != options.current {
                    let result=try request("session/set_model",["sessionId":session,"modelId":agent.choice])
                    options.models["currentModelId"]=agent.choice
                    options.merge(result)
                }
            }
            guard options.current==agent.choice else{throw Failure("The client did not confirm this selection. No message was sent.")}
        }
        if !agent.effort.isEmpty {
            guard let option=options.effort else{throw Failure("Choose an effort level supported by this client.")}
            try set(option,to:agent.effort)
        }
    }
    func perform(_ prompt:String?) throws -> AgentExchange {
        let editable=project != nil
        let capabilities:Object=["fs":["readTextFile":editable,"writeTextFile":editable],"terminal":false]
        let info:Object=["name":"ai-council","title":"AI Council","version":Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.8.0"]
        let start=try request("initialize",["protocolVersion":1,"clientCapabilities":capabilities,"clientInfo":info])
        guard start.number("protocolVersion")==1 else{throw Failure("This client needs a different ACP version.")}
        let result=try request("session/new",["cwd":work.path,"mcpServers":[]])
        session=result.string("sessionId")
        guard !session.isEmpty,session.utf8.count<=1024 else{throw Failure("The client did not create an ACP session.")}
        options=ClientOptions(result)
        if !editable && prompt != nil {try planMode()}
        let initial=options.current
        try selectModel()
        var menu=options.menu(agent)
        if agent.choice != ModelMenu.automatic && !initial.isEmpty {menu.current=initial;menu.finish()}
        guard let prompt else{return AgentExchange(menu:menu)}
        active=true
        let turn=try request("session/prompt",["sessionId":session,"prompt":[["type":"text","text":prompt]]])
        active=false
        if editable && !refusedFiles.isEmpty {throw Failure("The client could not write a requested file. Check the project before retrying.")}
        guard turn.string("stopReason")=="end_turn",!trimmed(message).isEmpty else {
            if denied {throw Failure("This client requested a tool outside the approved scope.")}
            throw Failure("The client did not complete this turn.")
        }
        var receipt:Object=["type":"agent","protocol":"ACP","client":agent.executable?.lastPathComponent ?? agent.command,
                            "model":agent.choice,"pid":Int(pid)]
        if !writtenFiles.isEmpty {receipt["fileCount"]=writtenFiles.count}
        if !agent.effort.isEmpty {receipt["effort"]=agent.effort}
        if !options.current.isEmpty {receipt["configured"]=options.current}
        let model=turn.string("modelId").isEmpty ? turn.string("model") : turn.string("modelId")
        if ModelMenu.valid(model){receipt["reported"]=model}
        if session.range(of:"^[A-Za-z0-9._-]{6,128}$",options:.regularExpression) != nil {receipt["session"]=session}
        let usage=turn.object("usage")
        return AgentExchange(menu:menu,answer:Answer(text:trimmed(message),input:max(0,usage.number("inputTokens")),
            output:max(0,usage.number("outputTokens")),receipt:receipt))
    }
}

extension Job {
    func exchange(_ agent:Agent,arguments:[String],prompt:String?,folder:URL?) async throws -> AgentExchange {
        guard let binary=agent.executable else{throw Failure("The local agent is not installed.")}
        guard (prompt?.utf8.count ?? 0)<=180_000 else{throw Failure("Shorten the agenda or reference material.")}
        try Task.checkCancellation()
        return try await withTaskCancellationHandler(operation:{
            try await withCheckedThrowingContinuation { continuation in
                DispatchQueue.global(qos:.userInitiated).async { [self] in
                    let fm=FileManager.default
                    let scratch=fm.temporaryDirectory.appendingPathComponent("council-acp-"+UUID().uuidString,isDirectory:true)
                    let cwd=folder ?? scratch.appendingPathComponent("work",isDirectory:true)
                    let proc=Process(),input=Pipe(),output=Pipe()
                    let deadline=DispatchWorkItem{[weak self] in self?.cancel("The agent timed out. No replacement was selected.")}
                    let outcome:Result<AgentExchange,Error>
                    do {
                        try fm.createDirectory(at:scratch,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
                        if folder==nil {try fm.createDirectory(at:cwd,withIntermediateDirectories:false)}
                        proc.executableURL=binary
                        proc.arguments=arguments
                        proc.currentDirectoryURL=cwd
                        if let profile=agent.openCodeProfile {
                            proc.environment=try profile.prepare(in:scratch,editable:folder != nil)
                        }else{proc.environment=agent.environment()}
                        proc.standardInput=input
                        proc.standardOutput=output
                        proc.standardError=FileHandle.nullDevice
                        _=fcntl(input.fileHandleForWriting.fileDescriptor,F_SETNOSIGPIPE,1)
                        try launch(proc)
                        let limit=prompt==nil ? 24.0 : folder==nil ? 420.0 : 1800.0
                        DispatchQueue.global().asyncAfter(deadline:.now()+limit,execute:deadline)
                        let session=AgentSession(agent,dir:cwd,folder:folder,input:input.fileHandleForWriting,
                            output:output.fileHandleForReading,pid:proc.processIdentifier,running:{self.running})
                        outcome = .success(try session.perform(prompt))
                    }catch{outcome = .failure(error)}
                    deadline.cancel()
                    try? input.fileHandleForWriting.close()
                    try? output.fileHandleForReading.close()
                    // Allow a short EOF shutdown. Some daemons launch helpers
                    // that keep stdout open for the lifetime of a session.
                    if proc.isRunning {
                        let pid=proc.processIdentifier
                        for _ in 0..<12 where proc.isRunning {usleep(10_000)}
                        if proc.isRunning && pid>1 {
                            kill(getpgid(pid)==pid ? -pid : pid,SIGTERM)
                            for _ in 0..<12 where proc.isRunning {usleep(10_000)}
                            if proc.isRunning {kill(getpgid(pid)==pid ? -pid : pid,SIGKILL)}
                        }
                    }
                    let reason=done()
                    try? fm.removeItem(at:scratch)
                    if let reason {continuation.resume(throwing:Failure(reason))}
                    else {continuation.resume(with:outcome)}
                }
            }
        },onCancel:{self.cancel()})
    }
}
