import Foundation
import Darwin

struct Agent {
    let id: String
    let label: String
    let model: String
    let command: String
    var acpArgs:[String]? = nil
    var site=""
    var aliases:[String]=[]
    var openCodeProfile:OpenCodeProfile?
    var selected=""
    var effort=""
    var choice:String {selected.isEmpty ? model : selected}
    var modelFlags:[String] {
        choice==ModelMenu.automatic ? [] : ["--model",choice]
    }
    var claudeFlags:[String] {modelFlags + (effort.isEmpty ? [] : ["--effort",effort])}
    func configured(_ data:Object) throws -> Agent {
        let modelID=data.string("model"), level=data.string("effort")
        guard modelID.isEmpty || ModelMenu.valid(modelID) || (modelID==ModelMenu.automatic && model==ModelMenu.automatic)
            else {throw Failure("Enter a valid model ID.")}
        guard level.isEmpty || ((protocolArguments != nil || ["codex","claude"].contains(id)) && ModelMenu.levels.contains(level))
            else {throw Failure("Choose an effort level supported by this client.")}
        var agent=self
        agent.selected=modelID
        agent.effort=level
        return agent
    }
    var summary: Object {
        let available=executable != nil
        var info:Object=["id":id,"name":label,"models":[model],"icon":icon,"client":executable?.lastPathComponent ?? command,"acp":protocolArguments != nil,"agent":true,"files":true,"installed":available,"wire":"cli"]
        if available{info.merge(ModelMenu.local(self).json){_,new in new}}
        return info
    }
    func prepare(prompt: String, folder: URL?) throws -> ([String], String?) {
        guard prompt.utf8.count <= 180_000 else { throw Failure("Context too long for \(label). Shorten the material and try again.") }
        let edit = folder != nil
        switch id {
        case "codex":
            var args = ["exec","--json","--ephemeral","--sandbox",edit ? "workspace-write" : "read-only"]
            args+=modelFlags
            if !effort.isEmpty {args+=["-c","model_reasoning_effort=\"\(effort)\""]}
            if !edit { args += ["--skip-git-repo-check"] }
            return (args + ["-"],prompt)
        case "claude":
            var args = ["-p","--output-format","json","--strict-mcp-config","--no-session-persistence"]
            if edit { args += ["--permission-mode","acceptEdits"] }
            else { args += ["--safe-mode","--tools",""] }
            return (args+claudeFlags,prompt)
        case "deepseek":
            guard let overlay = Bundle.main.url(forResource:"deepseek",withExtension:"yml") else {
                throw Failure("The DeepSeek account configuration is missing. Reinstall AI Council.")
            }
            return (["--profile","headless","--patch",overlay.path,"--json","--permission-mode",edit ? "workspace-write" : "read-only","--approval-policy","never","-"], prompt)
        case "qwen":
            return (modelFlags + ["--approval-mode", edit ? "auto-edit" : "plan","--output-format","text","-p",prompt],nil)
        case "grok":
            let permissions = edit ? ["--allow","Edit","--allow","Read","--deny","Bash","--deny","MCPTool"] : ["--tools",""]
            return (["--no-auto-update"] + modelFlags + permissions + ["--output-format","plain","-p",prompt],nil)
        case "gemini":
            return (modelFlags + ["--mode",edit ? "accept-edits" : "plan","--input-format","stream-json","--output-format","stream-json"],try inputText(prompt))
        default: throw Failure("Unknown local agent.")
        }
    }
    func inputText(_ text:String) throws -> String {
        if id=="gemini" || id=="claude" {
            let frame:Object = id=="gemini" ? ["event":"user","message":["content":text]] :
                ["type":"user","message":["role":"user","content":text]]
            return String(decoding:try JSONSerialization.data(withJSONObject:frame),as:UTF8.self)+"\n"
        }
        return text
    }
    func standbyArgs() throws -> [String]? {
        switch id {
        case "codex","deepseek","gemini": return try prepare(prompt:"",folder:nil).0
        case "claude": return ["-p","--input-format","stream-json","--output-format","stream-json","--verbose","--strict-mcp-config","--no-session-persistence","--safe-mode","--tools",""] + claudeFlags
        default:return nil
        }
    }
    func parse(_ output: String, diagnostic: String, status: Int32, pid:Int32=0) throws -> Answer {
        var session="",actualModel="",responseModel=""
        var text = "", input = 0, out = 0, completed = false
        var toolError = ""
        if ["grok","qwen"].contains(id) {
            text = trimmed(output)
            completed = !text.isEmpty
        } else {
            for line in output.split(separator:"\n") {
                guard let e = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? Object else { continue }
                if id=="codex", e.string("type")=="thread.started" { session=e.string("thread_id") }
                if id=="claude",e.string("type")=="assistant",!e.object("message").string("model").isEmpty { responseModel=e.object("message").string("model") }
                if id=="claude", !e.string("session_id").isEmpty { session=e.string("session_id") }
                if id=="deepseek", !e.string("sessionId").isEmpty { session=e.string("sessionId") }
                if !e.string("model").isEmpty {actualModel=e.string("model")}
                if id=="gemini", e.string("event")=="result" {
                    session=e.object("result").string("conversation_id")
                    let result=e.object("result"), usage=result.object("usage")
                    text=result.string("response")
                    completed=result.string("status")=="SUCCESS" && !text.isEmpty
                    input=usage.number("input_tokens")
                    out=usage.number("output_tokens")+usage.number("thinking_tokens")
                    if !completed { toolError=String(describing:result["error"] ?? "") }
                    continue
                }
                let usage = e.object("usage")
                switch (id, e.string("type")) {
                case ("codex","item.completed"):
                    let item = e.object("item")
                    if item.string("type") == "agent_message" { text = item.string("text") }
                case ("codex","turn.completed"):
                    input += usage.number("input_tokens")
                    out += usage.number("output_tokens")
                    completed = true
                case ("codex","turn.failed"),("codex","error"):
                    toolError = e.object("error").string("message") + e.string("message")
                case ("claude","result"):
                    text = e.string("result")
                    let used=e.object("modelUsage").keys.sorted()
                    if !used.isEmpty {responseModel=used.joined(separator:", ")}
                    completed = !e.flag("is_error")
                    input = usage.number("input_tokens") + usage.number("cache_read_input_tokens") + usage.number("cache_creation_input_tokens")
                    out = usage.number("output_tokens")
                    if !completed { toolError = text }
                case ("deepseek","status") where e.string("phase") == "step_end":
                    input += usage.number("inputTokens")
                    out += usage.number("outputTokens")
                case ("deepseek","final"):
                    completed = e.object("reason").string("kind") == "completed"
                    text = e.string("text")
                    toolError = e.object("reason").object("error").string("code")
                default: continue
                }
            }
        }
        let info = (diagnostic + " " + toolError + (status == 0 ? "" : output)).lowercased()
        if status != 0 || !completed || trimmed(text).isEmpty ||
            (id == "gemini" && text.lowercased().hasPrefix("authentication required")) {
            if info.contains("location is not supported") || info.contains("unsupported region") || info.contains("region not supported") {
                throw Failure("\(label) declined the request for this location. Check availability with your provider, or select a different participant.")
            }
            if ["login","sign in","sign_in","authenticat","unauthoriz","401","credential"].contains(where:info.contains) {
                throw Failure("Sign in to \(label) in its own app or CLI, then retry.")
            }
            if ["quota","rate limit","429","insufficient balance","usage limit"].contains(where:info.contains) {
                throw Failure("\(label) is at its usage limit. Check its plan and try again later.")
            }
            if info.contains("git") && (info.contains("trust") || info.contains("repository")) {
                throw Failure("\(label) requires a trusted Git repository. Choose a project folder.")
            }
            if info.contains("model") && (info.contains("unknown") || info.contains("not found") || info.contains("not recognized")) {
                throw Failure("The configured model isn’t available to \(label). Check the CLI’s current model list.")
            }
            throw Failure("\(label) did not return a complete reply (exit \(status)). Check the agent’s login and connection.")
        }
        var receipt:Object=["type":"agent","client":executable?.lastPathComponent ?? command,"exitCode":Int(status),"model":choice]
        if !effort.isEmpty{receipt["effort"]=effort}
        if !responseModel.isEmpty {receipt["reported"]=String(responseModel.prefix(300))}
        else if ModelMenu.valid(actualModel){receipt["reported"]=actualModel}
        if id=="claude" || id=="codex" || id=="qwen" {
            let config=ModelMenu.local(self)
            if !config.route.isEmpty {receipt["route"]=config.route}
            if !config.current.isEmpty && choice==ModelMenu.automatic {receipt["configured"]=config.current}
        }
        if pid>0 {receipt["pid"]=Int(pid)}
        if session.range(of:"^[A-Za-z0-9._-]{6,128}$",options:.regularExpression) != nil { receipt["session"]=session }
        return Answer(text:trimmed(text),input:input,output:out,receipt:receipt)
    }
}

// Each request owns its child, pipes and deadline. An interruption targets just
// this child's process group when it has one, never the app's group.
final class Job: @unchecked Sendable {
    private let lock = NSLock()
    private var process: Process?
    private var stopped: String?
    private(set) var childPID:Int32=0
    var livePID:Int32? {
        lock.lock(); defer {lock.unlock()}
        guard let process,process.isRunning,stopped==nil else{return nil}
        return process.processIdentifier
    }
    var running:Bool {
        lock.lock(); defer { lock.unlock() }
        return process?.isRunning==true && stopped==nil
    }
    func cancel(_ reason: String = "Request cancelled.") {
        lock.lock()
        if stopped == nil { stopped = reason }
        let proc = process
        lock.unlock()
        guard let proc, proc.isRunning else { return }
        let pid = proc.processIdentifier
        if pid > 1 && getpgid(pid) == pid { kill(-pid,SIGTERM) }
        else if proc.isRunning { proc.terminate() }
        DispatchQueue.global().asyncAfter(deadline: .now()+1.5) {
            guard proc.isRunning, pid > 1 else { return }
            kill(getpgid(pid) == pid ? -pid : pid, SIGKILL)
        }
    }
    func launch(_ proc: Process) throws {
        lock.lock(); defer { lock.unlock() }
        if let stopped { throw Failure(stopped) }
        try proc.run()
        process = proc
        childPID=proc.processIdentifier
    }
    func done() -> String? {
        lock.lock(); defer { lock.unlock() }
        process = nil
        return stopped
    }
    func call(_ agent: Agent, prompt: String, folder: URL?) async throws -> Answer {
        if let args=agent.protocolArguments,try await agent.hasAgentProtocol() {
            return try await exchange(agent,arguments:args,prompt:prompt,folder:folder).reply()
        }
        guard agent.effort.isEmpty || agent.id != "qwen" else{throw Failure("Choose an effort level supported by this client.")}
        let (args, input) = try agent.prepare(prompt:prompt, folder:folder)
        let (out, err, code) = try await command(agent,args:args,input:input,folder:folder,timeout:folder == nil ? 420 : 1800)
        return try agent.parse(out, diagnostic:err, status:code,pid:childPID)
    }
    func command(_ agent:Agent, args:[String], input:String? = nil, folder:URL? = nil, timeout:Double, feed:Pipe? = nil) async throws -> (String,String,Int32) {
        guard let executable = agent.executable else { throw Failure("\(agent.label) is not installed on this Mac.") }
        let fm = FileManager.default
        let work = fm.temporaryDirectory.appendingPathComponent("council-" + UUID().uuidString)
        try fm.createDirectory(at:work,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        defer { try? fm.removeItem(at:work) }
        let proc = Process()
        proc.currentDirectoryURL = folder ?? work
        proc.executableURL = executable
        var launchArgs=args
        if agent.id=="deepseek", agent.choice != agent.model, let index=args.firstIndex(of:"--patch"),index+1<args.count {
            guard ModelMenu.valid(agent.choice) else {throw Failure("Invalid DeepSeek model ID.")}
            let source=try String(contentsOfFile:args[index+1],encoding:.utf8)
            let custom=work.appendingPathComponent("seat.yml")
            try source.replacingOccurrences(of:"model: deepseek-flash",with:"model: \"\(agent.choice)\"").write(to:custom,atomically:true,encoding:.utf8)
            launchArgs[index+1]=custom.path
        }
        proc.arguments = launchArgs
        proc.environment = agent.environment()
        let stdout = Pipe(), stderr = Pipe()
        proc.standardOutput = stdout
        proc.standardError = stderr
        // A short-lived, unlinked file avoids both pipe deadlocks and exposing
        // the agenda on the command line for CLIs with stdin support.
        var handle: FileHandle?
        if let feed { proc.standardInput = feed }
        else if let input {
            let file = work.appendingPathComponent("input")
            try Data(input.utf8).write(to:file)
            handle = try FileHandle(forReadingFrom:file)
            try fm.removeItem(at:file)
            proc.standardInput = handle
        } else { proc.standardInput = FileHandle.nullDevice }
        defer { try? handle?.close() }
        return try await withTaskCancellationHandler(operation:{
            try await withCheckedThrowingContinuation { continuation in
                DispatchQueue.global(qos:.userInitiated).async { [self] in
                    do {
                        try launch(proc)
                        let deadline = DispatchWorkItem { [weak self] in self?.cancel("The agent timed out. No replacement was selected.") }
                        DispatchQueue.global().asyncAfter(deadline:.now() + timeout,execute:deadline)
                        let group = DispatchGroup()
                        let capture = CapturedOutput()
                        func readPipe(_ pipe: Pipe, error: Bool) {
                            group.enter()
                            DispatchQueue.global().async {
                                defer { group.leave() }
                                let source = pipe.fileHandleForReading
                                while let bytes = try? source.read(upToCount: 32768), !bytes.isEmpty {
                                    if !capture.append(bytes, error:error) { self.cancel("The agent response exceeded the size limit.") }
                                }
                            }
                        }
                        readPipe(stdout,error:false)
                        readPipe(stderr,error:true)
                        proc.waitUntilExit()
                        deadline.cancel()
                        if group.wait(timeout:.now()+2) == .timedOut {
                            try? stdout.fileHandleForReading.close()
                            try? stderr.fileHandleForReading.close()
                        }
                        if let reason = done() { throw Failure(reason) }
                        let (out, err) = capture.strings()
                        continuation.resume(returning:(out,err,proc.terminationStatus))
                    } catch { continuation.resume(throwing:error) }
                }
            }
        },onCancel:{ self.cancel() })
    }
}

private final class CapturedOutput: @unchecked Sendable {
    let lock = NSLock()
    var out = Data(), err = Data()
    func append(_ data:Data, error:Bool) -> Bool {
        lock.lock(); defer { lock.unlock() }
        if error {
            err.append(data)
            if err.count > 4096 { err = Data(err.suffix(4096)) }
        } else {
            if out.count + data.count > 16*1024*1024 { return false }
            out.append(data)
        }
        return true
    }
    func strings() -> (String, String) {
        lock.lock(); defer { lock.unlock() }
        return (String(decoding:out,as:UTF8.self),String(decoding:err,as:UTF8.self))
    }
}
