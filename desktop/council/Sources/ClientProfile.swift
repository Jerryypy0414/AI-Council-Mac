import Foundation

// Narrow hints for the picker. Each client still reads its real configuration.
// Never forward tokens, full endpoints, config text or auth files to WebKit.
struct ClientProfile {
    var model=""
    var effort=""
    var route=""
    var custom=false
    var variables=Set<String>()
    static func host(_ string:String) -> String {
        guard let url=URLComponents(string:string),["http","https"].contains(url.scheme?.lowercased() ?? ""),
              let value=url.host, value.range(of:#"^[A-Za-z0-9.:\-]{1,253}$"#,options:.regularExpression) != nil else{return ""}
        return value
    }
    static func field(_ value:String)->String {ModelMenu.valid(value) ? value : ""}
    static func read(_ url:URL, limit:Int=2_000_000)->Data? {
        guard let values=try? url.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey]),values.isRegularFile==true,
              let size=values.fileSize,size<limit,let data=try? Data(contentsOf:url),data.count<limit else{return nil}
        return data
    }
    // Ignore unfamiliar TOML (including multiline values) instead of inferring a
    // provider from an unrelated section, a commented example or a secret.
    struct Settings {
        private var rows=[String:[String:String]]()
        init(_ url:URL) {
            guard let data=ClientProfile.read(url),let text=String(data:data,encoding:.utf8) else{return}
            var section="", multiline=""
            for line in text.components(separatedBy:.newlines) {
                let row=trimmed(line)
                if !multiline.isEmpty {if row.contains(multiline){multiline=""};continue}
                if row.isEmpty || row.hasPrefix("#") {continue}
                if row.hasPrefix("[") {
                    section="?"
                    if let end=row.firstIndex(of:"]") {
                        let key=String(row[row.index(after:row.startIndex)..<end])
                            .replacingOccurrences(of:"\"",with:"").replacingOccurrences(of:"'",with:"")
                        if ModelMenu.valid(key){section=key}
                    }
                    continue
                }
                let parts=row.split(separator:"=",maxSplits:1)
                guard parts.count==2 else{continue}
                let name=trimmed(String(parts[0])), raw=trimmed(String(parts[1]))
                guard let quote=raw.first, quote=="\"" || quote=="'" else{continue}
                let triple=String(repeating:quote,count:3)
                if raw.hasPrefix(triple) {if !raw.dropFirst(3).contains(triple){multiline=triple};continue}
                guard ["model","default_model","model_provider","model_reasoning_effort","profile","base_url",
                       "openai_base_url","env_key","api_key_env","provider","type"].contains(name),
                      let end=raw.dropFirst().firstIndex(of:quote) else {continue}
                let value=String(raw[raw.index(after:raw.startIndex)..<end])
                let tail=trimmed(String(raw[raw.index(after:end)...]))
                if tail.isEmpty || tail.hasPrefix("#") {
                    rows[section,default:[:]][name]=name.hasSuffix("base_url") ? ClientProfile.host(value) : ClientProfile.field(value)
                }
            }
        }
        func get(_ key:String,_ section:String="")->String {rows[section]?[key] ?? ""}
    }
    static func codex()->Self {
        let config=Settings(ModelMenu.path(".codex/config.toml"))
        let profile=config.get("profile")
        func setting(_ key:String)->String {
            let override=profile.isEmpty ? "" : config.get(key,"profiles."+profile)
            return override.isEmpty ? config.get(key) : override
        }
        let provider=setting("model_provider")
        let section="model_providers."+provider
        let gateway=setting("openai_base_url")
        var value=Self(model:setting("model"),effort:setting("model_reasoning_effort"))
        if !ModelMenu.levels.contains(value.effort){value.effort=""}
        value.route=config.get("base_url",section)
        if value.route.isEmpty && (provider.isEmpty || provider=="openai") {value.route=gateway}
        value.custom=(!provider.isEmpty && provider != "openai") || (!value.route.isEmpty && value.route != "api.openai.com")
        if value.route.isEmpty && value.custom {value.route=provider}
        let variable=config.get("env_key",section)
        if !variable.isEmpty {value.variables.insert(variable)}
        return value
    }
    static func kimi(_ choice:String)->Self {
        let root=Agent.clientRoot("KIMI_CODE_HOME") ?? Agent.home.appendingPathComponent(".kimi-code")
        let current=root.appendingPathComponent("config.toml")
        let file=FileManager.default.fileExists(atPath:current.path) ? current : ModelMenu.path(".kimi/config.toml")
        let cfg=Settings(file)
        let fallback=cfg.get("default_model")
        let id=choice==ModelMenu.automatic ? fallback : choice
        let section="models."+id,provider="providers."+cfg.get("provider",section)
        let raw=cfg.get("model",section)
        var value=Self(model:raw.isEmpty ? id : raw,route:cfg.get("base_url",provider))
        let key=cfg.get("api_key_env",provider)
        if !key.isEmpty { value.variables.insert(key) }
        return value
    }
    static func openCode()->Object {
        let home=Agent.clientRoot("XDG_CONFIG_HOME") ?? Agent.home.appendingPathComponent(".config")
        let root=Agent.clientRoot("OPENCODE_CONFIG_DIR") ?? home.appendingPathComponent("opencode")
        var urls=["opencode.jsonc","opencode.json"].map{root.appendingPathComponent($0)}
        if let file=ProcessInfo.processInfo.environment["OPENCODE_CONFIG"],file.hasPrefix("/") {
            urls.insert(URL(fileURLWithPath:file),at:0)
        }
        for url in urls {
            guard let data=read(url),let json=try? JSONSerialization.jsonObject(with:data,options:[.json5Allowed]) as? Object else{continue}
            return json
        }
        return [:]
    }
    static func openCodeVariables(_ config:Object,choice:String)->Set<String>{
        let model=choice==ModelMenu.automatic ? config.string("model") : choice
        let providerID=String(model.split(separator:"/",maxSplits:1).first ?? "")
        var variables=Set<String>()
        let key=config.object("provider").object(providerID).object("options").string("apiKey")
        if key.hasPrefix("{env:"),key.hasSuffix("}") {variables.insert(String(key.dropFirst(5).dropLast()))}
        if let name=["openai":"OPENAI_API_KEY","anthropic":"ANTHROPIC_API_KEY","google":"GOOGLE_GENERATIVE_AI_API_KEY",
                     "deepseek":"DEEPSEEK_API_KEY","openrouter":"OPENROUTER_API_KEY","mistral":"MISTRAL_API_KEY",
                     "alibaba":"DASHSCOPE_API_KEY","xai":"XAI_API_KEY","moonshotai":"MOONSHOT_API_KEY"][providerID] {
            variables.insert(name)
        }
        return variables
    }
}

extension Agent {
    // Finder may have fewer variables than a terminal. Never source shell startup
    // scripts, merge credentials from other agents, or pass Council's saved keys.
    func environment(_ inherited:[String:String]=ProcessInfo.processInfo.environment)->[String:String] {
        var env=inherited
        var allowed=Set<String>()
        let owned:[String:[String]]=[
            "claude":["ANTHROPIC_API_KEY","ANTHROPIC_AUTH_TOKEN","CLAUDE_CODE_OAUTH_TOKEN"],
            "gemini-cli":["GEMINI_API_KEY","GOOGLE_API_KEY","GOOGLE_APPLICATION_CREDENTIALS"],
            "grok":["XAI_API_KEY","GROK_API_KEY"], "qwen":["QWEN_API_KEY","DASHSCOPE_API_KEY"],
            "kimi":["KIMI_API_KEY","MOONSHOT_API_KEY"], "copilot":["GH_TOKEN","GITHUB_TOKEN","COPILOT_GITHUB_TOKEN"],
            "opencode":["OPENCODE_API_KEY"],"vibe":["MISTRAL_API_KEY"],"cursor":["CURSOR_API_KEY"],
            "droid":["FACTORY_API_KEY"],"devin":["DEVIN_API_KEY"],"auggie":["AUGMENT_SESSION_AUTH"],
            "qoder":["QODER_PERSONAL_ACCESS_TOKEN"],"minimax-code":["MINIMAX_API_KEY"]
        ]
        allowed.formUnion(owned[id] ?? [])
        switch id {
        case "codex": allowed.formUnion(ClientProfile.codex().variables)
        case "kimi": allowed.formUnion(ClientProfile.kimi(choice).variables)
        case "opencode": allowed.formUnion(ClientProfile.openCodeVariables(ClientProfile.openCode(),choice:choice))
        case "qwen":
            let config=ModelMenu.localConfig(".qwen/settings.json")
            let model=choice==ModelMenu.automatic ? config.object("model").string("name") : choice
            for case let rows as [Object] in config.object("modelProviders").values {
                for row in rows where row.string("id")==model || model.hasPrefix(row.string("id")+"(") {allowed.insert(row.string("envKey"))}
            }
        default:break
        }
        let prefixes=["OPENCODE_":"opencode","KIMI_":"kimi","QWEN_":"qwen","ANTHROPIC_":"claude","CLAUDE_":"claude",
                      "GEMINI_":"gemini-cli","COPILOT_":"copilot","CURSOR_":"cursor","GROK_":"grok","DROID_":"droid"]
        for name in Array(env.keys) {
            let upper=name.uppercased()
            if upper.hasPrefix("DYLD_") || ["CLAUDECODE","NODE_OPTIONS","BASH_ENV","ENV","ZDOTDIR"].contains(upper) {
                env[name]=nil
                continue
            }
            if allowed.contains(name){continue}
            if upper.hasPrefix("CODEX_") || upper.hasPrefix("OPENAI_") ||
               prefixes.contains(where:{upper.hasPrefix($0.key) && id != $0.value}) ||
               ["_KEY","_TOKEN","_SECRET","_PASSWORD","_CREDENTIALS","_AUTH","_APIKEY","_ACCESS_KEY_ID"].contains(where:upper.hasSuffix) {
                env[name]=nil
            }
        }
        if id=="codex",let root=Agent.clientRoot("CODEX_HOME") {env["CODEX_HOME"]=root.path}
        if id=="auggie"{env["AUGMENT_DISABLE_AUTO_UPDATE"]="1"}
        if id=="droid"{env["DROID_DISABLE_AUTO_UPDATE"]="true";env["FACTORY_DROID_AUTO_UPDATE_ENABLED"]="false"}
        env["PATH"]=Agent.path.joined(separator:":")
        return env
    }
}
