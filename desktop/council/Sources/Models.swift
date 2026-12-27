import Foundation

/// Runtime model discovery. Only display data and supported levels leave the
/// native process. Secrets and the rest of the clients' config stay private.
struct ModelMenu {
    var ids=[String]()
    var titles=[String:String]()
    var efforts=[String:[String]]()
    var current=""
    var effort=""
    var route=""
    var source="Local defaults"
    var json:Object {
        ["models":ids,"modelNames":titles,"efforts":efforts,"defaultModel":current,
         "defaultEffort":effort,"route":route,"modelSource":source]
    }
    static let automatic="CLI default"
    static let levels=["none","minimal","low","medium","high","xhigh","max","ultra","persistent"]
    static func valid(_ value:String)->Bool {
        value.range(of:"^[A-Za-z0-9][A-Za-z0-9_.:/@+()\\[\\]-]{0,156}$",options:.regularExpression) != nil
    }
    mutating func add(_ id:String,_ label:String="",_ options:[String]=[]){
        guard id==Self.automatic || Self.valid(id) else {return}
        if !ids.contains(id) {guard ids.count<1000 else{return};ids.append(id)}
        if !label.isEmpty && label.count<151 && !label.contains(where:\.isNewline){titles[id]=label}
        let supported=options.filter{Self.levels.contains($0)}
        if !supported.isEmpty{efforts[id]=supported}
    }
    mutating func finish(){
        if ids.contains(Self.automatic) {
            titles[Self.automatic]=current.isEmpty ? "Client default" : "Default · "+current
            if efforts[Self.automatic]==nil,let known=efforts[current]{efforts[Self.automatic]=known}
        }
    }
    static func path(_ name:String)->URL {
        for (prefix,key) in [(".codex/","CODEX_HOME"),(".claude/","CLAUDE_CONFIG_DIR")] where name.hasPrefix(prefix) {
            if let dir=Agent.clientRoot(key){return dir.appendingPathComponent(String(name.dropFirst(prefix.count)))}
        }
        return Agent.home.appendingPathComponent(name)
    }
    static func localConfig(_ name:String)->Object{
        let file=path(name)
        guard let raw=ClientProfile.read(file,limit:12_000_000) else {return [:]}
        return (try? JSONSerialization.jsonObject(with:raw) as? Object) ?? [:]
    }
    static func local(_ agent:Agent)->Self{
        var menu=Self()
        menu.add(agent.model)
        switch agent.id {
        case "codex":
            let profile=ClientProfile.codex()
            menu.current=profile.model
            menu.route=profile.route
            menu.effort=profile.effort
            if profile.custom {
                menu.source="Codex provider settings"
                break
            }
            let rows=localConfig(".codex/models_cache.json").list("models")
            for row in rows where row.string("visibility")=="list" && !row.flag("hidden") {
                let id=row.string("slug")
                menu.add(id,row.string("display_name"),row.list("supported_reasoning_levels").map{$0.string("effort")})
                if menu.current.isEmpty && row.flag("is_default"){menu.current=id}
            }
            if menu.ids.count>1 {menu.source="Codex model cache"}
        case "claude":
            let profile=localConfig(".claude/settings.json"),env=profile.object("env")
            let raw=env.string("ANTHROPIC_MODEL").isEmpty ? profile.string("model") : env.string("ANTHROPIC_MODEL")
            let alias=raw.components(separatedBy:"[").first ?? ""
            let mapped=env.string("ANTHROPIC_DEFAULT_\(alias.uppercased())_MODEL")
            if valid(raw){menu.current=valid(mapped) ? mapped : raw}
            if levels.contains(profile.string("effortLevel")){menu.effort=profile.string("effortLevel")}
            menu.route=ClientProfile.host(env.string("ANTHROPIC_BASE_URL"))
            for alias in ["opus","sonnet","haiku","fable"] {
                let mapped=env.string("ANTHROPIC_DEFAULT_\(alias.uppercased())_MODEL")
                if valid(mapped){menu.add(alias,alias.capitalized+" · "+mapped)}
            }
            if valid(raw){menu.add(raw)}
            menu.source="Claude Code settings"
        case "deepseek":
            menu.current=agent.model
            menu.add("deepseek-v4-pro")
            menu.source="Built-in Harness choices · Account access may vary"
        case "gemini": menu.source="Antigravity client default"
        case "kimi":
            let profile=ClientProfile.kimi(agent.choice)
            menu.current=profile.model
            menu.route=profile.route
            menu.source="Client settings"
        case "opencode":
            let config=ClientProfile.openCode()
            menu.current=ClientProfile.field(config.string("model"))
            let provider=String(menu.current.split(separator:"/",maxSplits:1).first ?? "")
            menu.route=ClientProfile.host(config.object("provider").object(provider).object("options").string("baseURL"))
            menu.source="Client settings"
        case "qwen","gemini-cli":
            let config=localConfig(agent.id=="qwen" ? ".qwen/settings.json" : ".gemini/settings.json")
            menu.current=ClientProfile.field(config.object("model").string("name"))
            if agent.id=="qwen" {
                for case let rows as [Object] in config.object("modelProviders").values {
                    for row in rows {
                        let id=row.string("id")
                        menu.add(id,row.string("name"))
                        if !id.isEmpty && id==menu.current {menu.route=ClientProfile.host(row.string("baseUrl"))}
                    }
                }
            }
            menu.source="Client settings"
        default: break
        }
        menu.finish()
        return menu
    }

    static func refresh(_ agent:Agent) async throws -> Self {
        var menu=local(agent)
        if let args=agent.protocolArguments,try await agent.hasAgentProtocol() {
            return try await Job().exchange(agent,arguments:args,prompt:nil,folder:nil).menu
        }
        switch agent.id {
        case "codex":
            if ClientProfile.codex().custom {return menu}
            let messages:[Object] = [
                ["method":"initialize","params":["clientInfo":["name":"ai_council","title":"AI Council","version":Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.8.0"]],"id":1],
                ["method":"initialized","params":Object()],
                ["method":"model/list","params":["limit":150,"includeHidden":false] as Object,"id":2]
            ]
            let response=try await discover(agent,args:["app-server","--listen","stdio://"],messages:messages)
            let rows=response.object("result").list("data")
            guard !rows.isEmpty else {throw Failure("Codex did not return a model list. Showing local choices.")}
            menu.ids=[automatic];menu.efforts=[:];menu.titles=[:]
            for row in rows where !row.flag("hidden") {
                let id=row.string("model").isEmpty ? row.string("id") : row.string("model")
                menu.add(id,row.string("displayName"),row.list("supportedReasoningEfforts").map{$0.string("reasoningEffort")})
                if row.flag("isDefault") {
                    if menu.current.isEmpty {menu.current=id}
                    if menu.effort.isEmpty && menu.current==id {menu.effort=row.string("defaultReasoningEffort")}
                }
            }
            menu.source="Reported by Codex"
        case "claude":
            let control:Object=["type":"control_request","request_id":"models","request":["subtype":"initialize"]]
            let response=try await discover(agent,args:agent.standbyArgs() ?? [],messages:[control])
            let rows=response.object("response").object("response").list("models")
            guard !rows.isEmpty else {throw Failure("Claude Code did not return a model list. Showing local choices.")}
            let names=menu.titles
            menu.ids=[automatic];menu.titles=[:]
            for row in rows {
                let id=row.string("value")=="default" ? automatic : row.string("value")
                menu.add(id,names[id] ?? row.string("displayName"),row.flag("supportsEffort") ? row["supportedEffortLevels"] as? [String] ?? [] : [])
            }
            menu.source="Reported by Claude Code"
        case "gemini":
            let (out,_,code)=try await Job().command(agent,args:["models"],timeout:14)
            guard code==0 else {throw Failure("Antigravity could not list models. Check your Google sign-in.")}
            menu.ids=[]
            for row in out.split(separator:"\n"){
                let pair=String(row).split(maxSplits:1,whereSeparator:\.isWhitespace).map(String.init)
                guard let id=pair.first,id.hasPrefix("gemini-") else {continue}
                menu.add(id,pair.count==2 ? trimmed(pair[1]) : id)
            }
            guard !menu.ids.isEmpty else {throw Failure("Antigravity returned no Gemini model IDs.")}
            // A default selection delegates to this user's client. Keep only
            // explicit model variants that the current account advertised.
            menu.ids.insert(automatic,at:0)
            menu.source="Reported by Antigravity"
        default:break
        }
        menu.finish()
        return menu
    }

    // One read-only, bounded capability handshake. Keep stdin open until the
    // requested reply, then release the child without submitting a user message.
    static func discover(_ agent:Agent,args:[String],messages:[Object]) async throws -> Object {
        guard let binary=agent.executable else{throw Failure("The local client is unavailable.")}
        return try await withCheckedThrowingContinuation { continuation in
            DispatchQueue.global(qos:.userInitiated).async {
                let p=Process(),inbox=Pipe(),outbox=Pipe()
                p.executableURL=binary
                p.arguments=args
                p.standardInput=inbox;p.standardOutput=outbox;p.standardError=FileHandle.nullDevice
                let temp=FileManager.default.temporaryDirectory.appendingPathComponent("models-\(UUID().uuidString)")
                p.environment=agent.environment()
                p.currentDirectoryURL=temp
                let timeout=DispatchWorkItem{
                    guard p.isRunning else{return}
                    let pid=p.processIdentifier
                    if pid>1 {kill(getpgid(pid)==pid ? -pid : pid,SIGKILL)}
                }
                defer{
                    timeout.cancel()
                    try? inbox.fileHandleForWriting.close()
                    if p.isRunning {
                        let pid=p.processIdentifier
                        if pid>1 { kill(getpgid(pid)==pid ? -pid : pid,SIGTERM) }
                        DispatchQueue.global().asyncAfter(deadline:.now()+1.0){
                            if p.isRunning && pid>1 {kill(getpgid(pid)==pid ? -pid : pid,SIGKILL)}
                        }
                    }
                    try? outbox.fileHandleForReading.close()
                    try? FileManager.default.removeItem(at:temp)
                }
                do {
                    try FileManager.default.createDirectory(at:temp,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
                    try p.run()
                    DispatchQueue.global().asyncAfter(deadline:.now()+14,execute:timeout)
                    for packet in messages {
                        let data=try JSONSerialization.data(withJSONObject:packet)+Data([10])
                        try inbox.fileHandleForWriting.write(contentsOf:data)
                    }
                    var buffer=Data(),count=0
                    while count<8_000_000 {
                        let chunk=outbox.fileHandleForReading.availableData
                        if chunk.isEmpty {break}
                        count+=chunk.count;buffer.append(chunk)
                        while let newline=buffer.firstIndex(of:10){
                            let line=buffer[..<newline]
                            buffer.removeSubrange(...newline)
                            guard let event=try? JSONSerialization.jsonObject(with:line) as? Object else {continue}
                            if (agent.id=="codex" && event.number("id")==2) ||
                                (agent.id=="claude" && event.string("type")=="control_response" && event.object("response").string("request_id")=="models") {
                                continuation.resume(returning:event);return
                            }
                        }
                    }
                }catch{}
                continuation.resume(throwing:Failure("\(agent.label) did not return its model list. Local choices are still available."))
            }
        }
    }
}
