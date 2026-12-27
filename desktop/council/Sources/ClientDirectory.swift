import Foundation

// Only these native definitions can launch processes. The picker receives
// display metadata, never an editable command, install script, or shell string.
// ACP argument vectors follow the upstream Agent Client Protocol registry.
extension Agent {
    private static func acp(_ id:String, _ label:String, _ command:String, _ args:[String],
                            _ site:String, aliases:[String]=[]) -> Self {
        Self(id:id,label:label,model:ModelMenu.automatic,command:command,acpArgs:args,site:site,aliases:aliases)
    }
    static let builtIns = [
        Agent(id:"codex",label:"Codex",model:"CLI default",command:"codex",site:"https://developers.openai.com/codex/cli/"),
        Agent(id:"claude",label:"Claude Code",model:"CLI default",command:"claude",site:"https://code.claude.com/docs/en/setup"),
        Agent(id:"gemini",label:"Antigravity",model:"CLI default",command:"agy",site:"https://antigravity.google/docs/getting-started/?tab=cli",aliases:["antigravity"]),
        Agent(id:"deepseek",label:"DeepSeek Harness",model:"deepseek-flash",command:"dsh",site:"https://www.deepseek.com/")
    ]
    static let extras:[Agent] = [
        Agent(id:"qwen",label:"Qwen Code",model:"CLI default",command:"qwen",acpArgs:["--acp"],site:"https://github.com/QwenLM/qwen-code#installation"),
        Agent(id:"grok",label:"Grok Build",model:"CLI default",command:"grok",site:"https://docs.grok.com/build/overview"),
        acp("kimi","Kimi Code","kimi",["acp"],"https://www.kimi.com/code/docs/en/kimi-code-cli/"),
        acp("opencode","OpenCode","opencode",["acp"],"https://opencode.ai/docs/"),
        acp("gemini-cli","Gemini CLI","gemini",["--acp"],"https://github.com/google-gemini/gemini-cli"),
        acp("copilot","GitHub Copilot","copilot",["--acp"],"https://github.com/features/copilot/cli/"),
        acp("cursor","Cursor Agent","cursor-agent",["acp"],"https://cursor.com/docs/cli/acp"),
        acp("cline","Cline","cline",["--acp"],"https://cline.bot/cli"),
        acp("kilo","Kilo Code","kilo",["acp"],"https://kilo.ai/",aliases:["kilocode"]),
        acp("kiro","Kiro CLI","kiro-cli",["acp"],"https://kiro.dev/docs/cli/acp/"),
        acp("goose","Goose","goose",["acp"],"https://block.github.io/goose/"),
        acp("vibe","Mistral Vibe","vibe-acp",[],"https://github.com/mistralai/mistral-vibe"),
        acp("droid","Factory Droid","droid",["exec","--output-format","acp-daemon"],"https://factory.ai/product/cli"),
        acp("auggie","Auggie","auggie",["--acp"],"https://github.com/augmentcode/auggie"),
        acp("devin","Devin CLI","devin",["acp"],"https://docs.devin.ai/cli"),
        acp("codebuddy","CodeBuddy Code","codebuddy",["--acp"],"https://www.codebuddy.cn/cli/",aliases:["codebuddy-code","cbc"]),
        acp("qoder","Qoder CLI","qodercli",["--acp"],"https://qoder.com/",aliases:["qoder"]),
        acp("minimax-code","MiniMax Code","code-acp",["acp"],"https://www.npmjs.com/package/@minimax-ai/code-acp"),
        acp("junie","JetBrains Junie","junie",["--acp=true"],"https://github.com/JetBrains/junie-acp-release"),
        acp("bob","IBM Bob","bob",["acp"],"https://bob.ibm.com/"),
        acp("pi","Pi","pi-acp",[],"https://github.com/svkozak/pi-acp")
    ]
    static let directory = builtIns + extras
    static var available:[Agent] { directory.filter { $0.executable != nil } }
    static var catalog:[Object] {
        directory.map { ["id":$0.id,"name":$0.label,"icon":$0.icon,"command":$0.command,"aliases":$0.aliases] }
    }
    var icon:String { id == "gemini" ? "antigravity" : id }
    // Preserve the existing Antigravity connection ID. Newer installations
    // may expose the stand-alone ACP program instead of the agy CLI.
    var protocolArguments:[String]? {
        if id=="gemini",executable?.lastPathComponent=="antigravity" {return ["acp","--process-per-session"]}
        return acpArgs
    }
    // Earlier Qwen Code builds offer only headless CLI mode. Detect that
    // before the turn, never retry a prompt on another transport or model.
    func hasAgentProtocol() async throws -> Bool {
        guard protocolArguments != nil else{return false}
        guard id=="qwen" else{return true}
        let (out,err,code)=try await Job().command(self,args:["--help"],timeout:12)
        try Task.checkCancellation()
        guard code==0 else{throw Failure("Could not start Qwen Code.")}
        return (out+err).contains("--acp")
    }
    static let home = FileManager.default.homeDirectoryForCurrentUser
    static func clientRoot(_ name:String)->URL? {
        guard let path=ProcessInfo.processInfo.environment[name],path.hasPrefix("/"),!path.hasPrefix("//") else{return nil}
        return URL(fileURLWithPath:path,isDirectory:true)
    }
    // No shell startup, package manager invocation or automatic installation.
    static func searchPath(home:URL) -> [String] {
        let perUser=[".local/bin",".grok/bin",".opencode/bin",".kimi/bin",".kimi-code/bin",".qwen/bin",
                     ".npm-global/bin",".npm/bin",".volta/bin",".bun/bin","Library/pnpm",
                     ".local/share/pnpm",".asdf/shims",".local/share/mise/shims",".cargo/bin",
                     ".cursor/bin",".kiro/bin",".factory/bin",".codebuddy/bin",".qoder/bin",
                     ".antigravity/bin",".local/share/uv/bin",".deno/bin"]
        var paths=["/opt/homebrew/bin","/usr/local/bin"]+perUser.map{home.appendingPathComponent($0).path}
        for (base,suffix) in [(".nvm/versions/node","/bin"),(".local/share/fnm/node-versions","/installation/bin"),
                              ("Library/Application Support/fnm/node-versions","/installation/bin")] {
            let versions=home.appendingPathComponent(base,isDirectory:true)
            let installed=(try? FileManager.default.contentsOfDirectory(atPath:versions.path)) ?? []
            let bins=installed.filter { $0.range(of:#"^v[0-9]+\.[0-9]+\.[0-9]+$"#,options:.regularExpression) != nil }
                .sorted { $0.compare($1,options:.numeric) == .orderedDescending }
                .map { versions.appendingPathComponent($0+suffix).path }
            paths.append(contentsOf:bins)
        }
        paths += ["/usr/bin","/bin","/usr/sbin","/sbin"]
        if home==Self.home {
            for part in (ProcessInfo.processInfo.environment["PATH"] ?? "").split(separator:":") {
                let path=String(part)
                guard path.hasPrefix("/"),!path.hasPrefix("/tmp/"),!path.contains("/.codex/tmp/"),
                    !path.contains("/var/folders/"),!paths.contains(path) else {continue}
                paths.append(path)
            }
        }
        return paths
    }
    static var path:[String] { searchPath(home:home) }
    var executable: URL? {
        let directories=Self.path
        var candidates=([command]+aliases).flatMap { name in directories.map { $0+"/"+name } }
        if id == "deepseek" {
            candidates.insert("/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh",at:0)
            candidates.append(Self.home.path+"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh")
        }
        if id == "junie" {
            for prefix in ["/Applications/",Self.home.path+"/Applications/"] {
                candidates.append(prefix+"Junie.app/Contents/MacOS/junie")
            }
        }
        if id == "codex" {
            for prefix in ["/Applications/",Self.home.path+"/Applications/"] {
                candidates.append(prefix+"ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex")
                candidates.append(prefix+"Codex.app/Contents/Resources/codex")
            }
        }
        return candidates.first { path in
            var directory:ObjCBool=false
            return FileManager.default.fileExists(atPath:path,isDirectory:&directory) && !directory.boolValue
                && FileManager.default.isExecutableFile(atPath:path)
        }.map { URL(fileURLWithPath:$0) }
    }
}
