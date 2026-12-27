import Foundation

extension Integration {
    @MainActor static func agentClients(root:URL) async throws {
        try check(Agent.directory.count==25 && Set(Agent.directory.map(\.id)).count==25,"Unique agent catalog")
        for agent in Agent.directory {
            try check(agent.site.hasPrefix("https://") && !agent.command.contains(" "),"Agent installation metadata")
            if !["codex","claude","gemini","grok","deepseek"].contains(agent.id) {
                try check(agent.acpArgs != nil && agent.choice==ModelMenu.automatic,"Agent transport \(agent.id)")
            }
        }
        let profile=root.appendingPathComponent("client-routes")
        try FileManager.default.createDirectory(at:profile,withIntermediateDirectories:true)
        let original=ProcessInfo.processInfo.environment["CODEX_HOME"]
        defer{if let original {setenv("CODEX_HOME",original,1)}else{unsetenv("CODEX_HOME")}}
        setenv("CODEX_HOME",profile.path,1)
        let config="""
        model_provider = "custom"
        model = "qwen-local"
        [model_providers.custom]
        base_url = "https://fixture.example/private/route"
        env_key = "DASHSCOPE_API_KEY"
        [model_providers.other]
        env_key = "UNRELATED_API_KEY"
        """
        let file=profile.appendingPathComponent("config.toml")
        try config.write(to:file,atomically:true,encoding:.utf8)
        let cache=#"{"models":[{"slug":"wrong_route","visibility":"list"}]}"#
        try cache.write(to:profile.appendingPathComponent("models_cache.json"),atomically:true,encoding:.utf8)
        let codex=try Accounts.lookup("codex")
        let local=ModelMenu.local(codex)
        try check(local.current=="qwen-local" && local.route=="fixture.example" && local.ids==["CLI default"],"Codex override and route isolation")
        let env=codex.environment(["DASHSCOPE_API_KEY":"placeholder","OPENAI_API_KEY":"unrelated","UNRELATED_API_KEY":"unrelated","CLAUDECODE":"1"])
        try check(env["DASHSCOPE_API_KEY"]=="placeholder" && !env.values.contains("unrelated") && env["CLAUDECODE"]==nil,"Provider-scoped environment")
        let args=try codex.prepare(prompt:"fixture",folder:nil)
        try check(!args.0.contains("--model") && args.1=="fixture","Keep existing client default")
        let after=try String(contentsOf:file,encoding:.utf8)
        try check(after==config,"Unchanged client configuration")

        let path=URL(fileURLWithPath:"Tests/acp_fixture.py").standardizedFileURL.path
        func client(_ variant:String="current")->Agent {
            Agent(id:"test-peer",label:"Test Peer",model:ModelMenu.automatic,command:"python3",acpArgs:["-I",path,variant])
        }
        let choices=try await ModelMenu.refresh(client())
        try check(choices.ids==["CLI default","test/default","next(openai)"] && choices.efforts[ModelMenu.automatic]==["low","high"],"Grouped ACP models and effort")
        let editor=try client().configured(["model":"next(openai)","effort":"high"])
        let reply=try await Job().call(editor,prompt:"test",folder:nil)
        try check(reply.text=="fixture next(openai)" && reply.output==3 && reply.input==9,"Only the completed assistant stream is shown")
        try check(reply.receipt?.string("configured")=="next(openai)" && reply.receipt?["reported"]==nil,"Settings are not a reported model")
        let old=try client("legacy").configured(["model":"next(openai)"])
        let legacy=try await Job().call(old,prompt:"test",folder:nil)
        try check(legacy.text==reply.text,"Legacy ACP model requests")
        let project=root.appendingPathComponent("project").resolvingSymlinksInPath()
        try FileManager.default.createDirectory(at:project,withIntermediateDirectories:true)
        let scope=ProjectScope(project)
        try FileManager.default.createSymbolicLink(at:project.appendingPathComponent("link"),withDestinationURL:profile)
        try check(scope.local("link/config.toml")==nil && scope.local("../escape")==nil && scope.local(".git/config")==nil,"Folder guard")
        let kimi:Object=["title":"Write","locations":[["path":"doc.txt"]]]
        try check(scope.permission(kimi,client:"kimi") && !scope.permission(kimi,client:"other"),"Kimi permission format")
        let output=try await Job().call(editor,prompt:"test",folder:project)
        let text=try String(contentsOf:project.appendingPathComponent("notes/sample.txt"),encoding:.utf8)
        try check(output.receipt?.number("fileCount")==1 && text=="first\nsecond","Project-scoped file exchange")
        for variant in ["refuse","partial","login","unlisted"] {
            do {
                let selected=try client(variant).configured(["model":variant=="unlisted" ? "missing" : "next(openai)"])
                _=try await Job().call(selected,prompt:"test",folder:nil)
                throw CheckError("Expected \(variant) rejection")
            }catch let failure as Failure{
                try check(!failure.message.contains("fixture-private-token"),"Raw login error was exposed")
            }
        }
        print("PASS · 25 agents, client routing, scoped credentials, ACP permissions, model selection and completion checks")
    }
}
