import AppKit
import WebKit
import UniformTypeIdentifiers

@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    let pool=AgentPool()
    let store: LocalStore
    var requests = [String:Task<Void,Never>]()
    var folders = [String:URL]()
    weak var window: NSWindow?
    var root: URL
    var active: Bool { !requests.isEmpty }
    var languageChanged: ((Bool) -> Void)?
    var appearanceChanged: ((String) -> Void)?
    private(set) var appearance = "dark"
    private var launchState: Object?

    func prepareWindow() {
        // Reuse the same snapshot for the first WebKit bootstrap.
        launchState=try? store.loadState()
        if let launchState { updatePreferences(launchState) }
    }
    private(set) var chinese = false
    private var systemLanguage: String { Locale.preferredLanguages.first ?? "en" }

    func updatePreferences(_ state: Object) {
        let prefs=state.object("prefs")
        let name=prefs.string("appearance")
        let mode=["light","system"].contains(name) ? name : "dark"
        if appearance != mode {
            appearance=mode
            appearanceChanged?(mode)
        }
        let preference = prefs.string("language")
        let next = preference == "zh-Hans" || (preference == "system" && Locale(identifier:systemLanguage).language.languageCode?.identifier == "zh")
        if next != chinese {
            chinese = next
            languageChanged?(next)
        }
    }
    init(store: LocalStore, root:URL) {
        self.store = store
        self.root = root
    }
    func cancelAll() {
        for task in requests.values { task.cancel() }
        folders.removeAll()
        pool.clear()
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.standardizedFileURL == root.standardizedFileURL,
              let data = message.body as? Object else { return replyHandler(nil,"Only the local app can access this bridge.") }
        let op = data.string("op")
        let arg = data.object("arg")
        let id = data.string("requestID")
        if op == "cancel" {
            for target in arg["ids"] as? [String] ?? [] { requests[target]?.cancel() }
            replyHandler(true,nil)
            return
        }
        guard !id.isEmpty,requests[id] == nil else { return replyHandler(nil,"Invalid request identifier.") }
        requests[id] = Task { [weak self] in
            guard let self else { return replyHandler(nil,"The app is closing.") }
            defer { self.requests.removeValue(forKey:id) }
            do {
                try Task.checkCancellation()
                let answer = try await self.execute(op, arg)
                try Task.checkCancellation()
                replyHandler(answer,nil)
            } catch {
                if Task.isCancelled || error is CancellationError { replyHandler(nil,"Request cancelled.") }
                else { replyHandler(nil,error.localizedDescription) }
            }
        }
    }

    // One-time seat handoff during an update. Only existing local identities
    // can be restored, without an agenda, project grant, sign-in or launch.
    private var handoffURL:URL {store.root.appendingPathComponent("resume-seats.json")}
    private var consumedHandoff:Data?
    private func restoredAPI(_ item:Object) -> Endpoint? {
        let id=item.string("id"), label=item.string("name")
        if !id.isEmpty { return store.providers.first { $0.id==id } }
        if let exact=store.providers.first(where: { $0.name==label }) { return exact }
        // Match the historical display aliases used by displayConnections.
        // Never change a stored provider, its ID or its Keychain reference.
        let aliases=["qwen":"Qwen","deepseek":"DeepSeek","grok":"Grok"]
        return store.providers.first { aliases[$0.icon]==label && $0.name==label+" API" }
    }
    private func resumeSeats()->[Object] {
        guard let raw=ClientProfile.read(handoffURL,limit:32_768),
              let rows=try? JSONSerialization.jsonObject(with:raw) as? [Object],rows.count<=80 else{return []}
        consumedHandoff=raw
        return rows.compactMap {item in
            let id=item.string("id")
            let provider=restoredAPI(item)
            let local=Agent.directory.first(where:{$0.id==id})
            guard let identity=local?.id ?? provider?.id, (0..<80).contains(item.number("seat")) else{return nil}
            let requested=item.string("model")
            var result:Object=["id":identity,"seat":item.number("seat"),"planner":item.flag("planner")]
            if ModelMenu.valid(requested){result["model"]=requested}
            if id=="opencode",!item.string("apiId").isEmpty {result["apiId"]=item.string("apiId")}
            if ModelMenu.levels.contains(item.string("effort")){result["effort"]=item.string("effort")}
            return result
        }
    }
    private func connections() throws -> [Object] {
        Agent.available.map(\.summary) + (try store.providers.map { try object($0) })
    }

    private func boundAPI(_ id:String,_ data:Object) throws -> Endpoint? {
        guard data["apiId"] != nil else{return nil}
        guard id=="opencode",data.string("effort").isEmpty,
              let api=store.providers.first(where:{$0.id==data.string("apiId")}),
              data.string("apiBase")==api.base,
              api.wire == .chat,api.models.contains(data.string("model")),ModelMenu.valid(data.string("model")) else{
            throw Failure("The saved API or model is unavailable. Choose a Chat Completions model in OpenCode settings.")
        }
        return api
    }
    private func runBound(_ agent:Agent,provider:Endpoint,prompt:String,folder:URL?) async throws -> Object {
        let relay=try OpenCodeLink(endpoint:provider,model:agent.choice,secrets:store.secrets(provider))
        defer {relay.close()}
        var client=agent
        client.openCodeProfile=try await relay.open()
        client.selected=OpenCodeProfile.model
        try Task.checkCancellation()
        var answer:Answer
        do{answer=try await pool.run(client,prompt:prompt,folder:folder,useStandby:false)}
        catch{
            try Task.checkCancellation()
            if let issue=relay.issue {throw issue}
            throw error
        }
        guard relay.completed>0 else {
            throw relay.issue ?? Failure("OpenCode did not use the selected API. Check the client version and model.")
        }
        var receipt=answer.receipt ?? [:]
        receipt["model"]=relay.model
        receipt["configured"]=relay.model
        receipt["route"]=try provider.address().host ?? provider.name
        receipt["reported"]=relay.reported.isEmpty ? nil : relay.reported
        answer.receipt=receipt
        return answer.json
    }
    func execute(_ op: String, _ data: Object) async throws -> Any {
        switch op {
        case "bootstrap":
            let state = try launchState ?? store.loadState()
            launchState=nil
            updatePreferences(state)
            return try ["providers":connections(), "agentCatalog":Agent.catalog, "resumeSeats":resumeSeats(), "state":state, "systemLanguage":systemLanguage,
                        "build": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0.0"] as Object
        case "saveState":
            try store.saveState(data)
            launchState=nil
            updatePreferences(data)
            return true
        case "activity":
            return pool.activity()
        case "modelMenu":
            let known=try Accounts.lookup(data.string("id"))
            let source=known.protocolArguments != nil ? try known.configured(data) : known
            return try await ModelMenu.refresh(source).json
        case "seat":
            _ = try boundAPI(data.string("id"),data)
            return try await pool.start(data.string("id"),options:data)
        case "unseat":
            pool.release(data.string("id"))
            return true
        case "standby":
            return pool.status()
        case "accountStatus":
            return try await Accounts.status(data.string("id"))
        case "signIn":
            pool.release(data.string("id"))
            return try await Accounts.signIn(data.string("id"))
        case "installInfo":
            try Accounts.installationPage(data.string("id"))
            return true
        case "providers":
            return try connections()
        case "discover","testDraft","add":
            let (candidate,credentials) = try store.prepare(data)
            if op == "discover" {
                let menu=try await Transport.discover(candidate,credentials)
                if data.flag("includeCapabilities"){return menu}
                return menu["models"] as? [String] ?? []
            }
            guard !candidate.defaultModel.isEmpty else { throw Failure("Choose a model or enter its ID.") }
            guard !Agent.directory.contains(where: { $0.label.lowercased() == candidate.name.lowercased() }) else {
                throw Failure("That name belongs to a built-in agent. Give this API connection a distinct name.")
            }
            var final = candidate
            if op == "testDraft" || data.flag("verify") {
                let result = try await Transport.invoke(candidate, credentials, prompt:"Connection test. Reply only with OK.", model:candidate.defaultModel, check:true)
                try Task.checkCancellation()
                guard !result.text.isEmpty else { throw Failure("The model sent an empty response.") }
                if op == "testDraft" { return ["model":candidate.defaultModel,"connected":true] as Object }
                final.checked = ISO8601DateFormatter().string(from: Date())
            }
            if !data.string("id").isEmpty && !store.providers.contains(where: {$0.id == candidate.id}) {
                throw Failure("The connection was removed while testing.")
            }
            try store.save(final,credentials:credentials)
            return try object(final)
        case "remove":
            try store.remove(data.string("id"))
            return true
        case "run":
            let id = data.string("provider")
            let linked=try boundAPI(id,data)
            let prompt = data.string("prompt")
            guard !trimmed(prompt).isEmpty && prompt.utf8.count < 800_000 else { throw Failure("Add an agenda or shorten the input.") }
            if let known = Agent.directory.first(where: { $0.id == id }) {
                guard known.executable != nil else {throw Failure("The local agent is not installed.")}
                let agent=try known.configured(data)
                var folder: URL?
                let token = data.string("folder")
                if !token.isEmpty {
                    guard data.string("purpose") == "execute",
                          let chosen = folders.removeValue(forKey:token), chosen.resolvingSymlinksInPath() == chosen else {
                        throw Failure("Choose the project folder again.")
                    }
                    folder = chosen
                }
                if let linked {return try await runBound(agent,provider:linked,prompt:prompt,folder:folder)}
                return try await pool.run(agent,prompt:prompt,folder:folder,useStandby:data.string("purpose")=="discuss").json
            }
            guard data.string("folder").isEmpty, data.string("purpose") != "execute" else {
                throw Failure("An API connection can join the discussion, but only an agent can execute the decision.")
            }
            guard let provider = store.providers.first(where:{ $0.id == id }) else {
                throw Failure("This provider is unavailable. Reconnect it in Settings.")
            }
            let model = data.string("model")
            guard provider.models.contains(model) else { throw Failure("This model is no longer configured for \(provider.name).") }
            return try await Transport.invoke(provider,store.secrets(provider),prompt:prompt,model:model,effort:data.string("effort")).json
        case "selectFolder":
            let panel = NSOpenPanel()
            panel.canChooseDirectories = true
            panel.canChooseFiles = false
            panel.allowsMultipleSelection = false
            panel.message = chinese ? "为所选的本地智能体指定项目文件夹。批准修改前，你可以先确认路径。" : "Choose a project for your selected local agent. You can review the path before approving edits."
            panel.prompt = chinese ? "选择项目" : "Choose project"
            guard let window else { throw Failure("No active window.") }
            let response = await panel.beginSheetModal(for:window)
            guard response == .OK, let url = panel.url?.standardizedFileURL.resolvingSymlinksInPath() else { return [:] as Object }
            guard url.pathComponents.count >= 4, url != Agent.home, url.lastPathComponent != ".git",
                  url.path != Agent.home.appendingPathComponent("Desktop").path,
                  url.path != Agent.home.appendingPathComponent("Documents").path,
                  !url.path.hasPrefix(Agent.home.appendingPathComponent("Library").path + "/"),
                  !url.path.hasPrefix("/System/") && !url.path.hasPrefix("/Applications/") else {
                throw Failure("Choose a specific project directory, not a system or personal root folder.")
            }
            let id = UUID().uuidString
            folders = [id:url]
            return ["folder":id,"path":url.path]
        case "copy":
            let board = NSPasteboard.general
            board.clearContents()
            return board.setString(data.string("text"),forType:.string)
        case "export":
            let panel = NSSavePanel()
            panel.nameFieldStringValue = chinese ? "AI Council — 会议记录.md" : "AI Council — Meeting.md"
            panel.prompt = chinese ? "导出" : "Export"
            panel.canCreateDirectories = true
            guard let window, await panel.beginSheetModal(for:window) == .OK, let file = panel.url else { return false }
            try data.string("text").write(to:file,atomically:true,encoding:.utf8)
            return true
        case "showStorage":
            NSWorkspace.shared.open(store.root)
            return true
        case "drag":
            if let e = NSApp.currentEvent,e.type == .leftMouseDown || e.type == .leftMouseDragged { window?.performDrag(with:e) }
            return true
        case "zoom":
            window?.performZoom(nil)
            return true
        case "loaded":
            if let raw=consumedHandoff,ClientProfile.read(handoffURL,limit:32_768)==raw{
                try? FileManager.default.removeItem(at:handoffURL)
                consumedHandoff=nil
            }
            window?.makeKeyAndOrderFront(nil)
            return true
        default: throw Failure("Unknown action.")
        }
    }
}
