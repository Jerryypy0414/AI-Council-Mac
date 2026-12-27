import AppKit

/// Only the provider's own client may negotiate OAuth. The web view never
/// receives URLs returned by the CLI, access tokens, login codes or raw output.
@MainActor
enum Accounts {
    static func lookup(_ id:String) throws -> Agent {
        guard let agent = Agent.directory.first(where:{$0.id == id}) else {
            throw Failure("Unsupported account provider.")
        }
        return agent
    }
    static func status(_ id:String) async throws -> String {
        let agent = try lookup(id)
        guard agent.executable != nil else { return "missing" }
        if agent.id != "qwen" && agent.protocolArguments != nil { return "installed" }
        switch id {
        case "codex":
            if ClientProfile.codex().custom {return "installed"}
            let (out,err,code) = try await Job().command(agent,args:["login","status"],timeout:12)
            guard code == 0 else { return "signedOut" }
            let status = (out + err).lowercased()
            if status.contains("chatgpt") { return "chatgpt" }
            if status.contains("api key") { return "key" }
            return "configured"
        case "claude":
            let (out,_,code) = try await Job().command(agent,args:["auth","status","--json"],timeout:15)
            guard code == 0, let status = try? JSONSerialization.jsonObject(with:Data(out.utf8)) as? Object else { return "signedOut" }
            return status.flag("loggedIn") ? "configured" : "signedOut"
        case "gemini":
            let (_,_,code) = try await Job().command(agent,args:["login","--status"],timeout:12)
            return code == 0 ? "google" : "signedOut"
        default:
            return "installed"
        }
    }
    static func signIn(_ id:String) async throws -> String {
        let agent = try lookup(id)
        guard agent.executable != nil else { throw Failure("Install the provider’s client first.") }
        guard agent.id=="qwen" || agent.protocolArguments==nil else {throw Failure("This provider manages sign-in in its own app.")}
        let args:[String]
        switch id {
        case "codex","gemini": args = ["login"]
        case "claude": args = ["auth","login","--claudeai"]
        case "grok": args = ["--no-auto-update","login"]
        case "deepseek":
            let path="/Applications/DeepSeek Harness.app"
            let url=URL(fileURLWithPath:FileManager.default.fileExists(atPath:path) ? path : Agent.home.path+path)
            guard Bundle(url:url)?.bundleIdentifier == "com.deepseek.dsh" else { throw Failure("DeepSeek Harness is unavailable.") }
            _ = try await NSWorkspace.shared.openApplication(at:url,configuration:.init())
            return "opened"
        case "qwen":
            guard let script = Bundle.main.url(forResource:"ConnectQwen",withExtension:"command"),
                let terminal = NSWorkspace.shared.urlForApplication(withBundleIdentifier:"com.apple.Terminal") else {
                throw Failure("Open Qwen Code and use /auth to connect your account.")
            }
            _ = try await NSWorkspace.shared.open([script],withApplicationAt:terminal,configuration:.init())
            return "opened"
        default:
            throw Failure("This provider manages sign-in in its own app.")
        }
        let (_,_,status) = try await Job().command(agent,args:args,timeout:300)
        guard status == 0 else { throw Failure("The provider did not complete sign-in. Retry, or sign in through its own app.") }
        if id == "grok" { return "configured" }
        let check = try await self.status(id)
        if check == "signedOut" { throw Failure("Sign-in has not finished. Complete it in your browser and refresh.") }
        return check
    }
    static func installationPage(_ id:String) throws {
        let agent=try lookup(id)
        guard let url=URL(string:agent.site),url.scheme=="https", NSWorkspace.shared.open(url) else {
            throw Failure("Open the provider’s own app to install its client.")
        }
    }
}
