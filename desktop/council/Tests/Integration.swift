import Foundation
import Security

struct CheckError:Error, CustomStringConvertible {
    var description:String
    init(_ s:String){description=s}
}
func check(_ value:Bool,_ name:String) throws {
    if !value { throw CheckError(name) }
}
@MainActor func rejected(_ name:String,_ step:() async throws -> Void) async throws {
    do { try await step() }
    catch {return}
    throw CheckError("Expected rejection: " + name)
}

@main
struct Integration {
    @MainActor static func main() async throws {
        guard CommandLine.arguments.count==2, CommandLine.arguments[1].hasPrefix("http://127.0.0.1:") else {throw CheckError("Supply the local http_fixture.py URL.")}
        let url=CommandLine.arguments[1]
        let fm=FileManager.default
        let dir=fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let key="local-council-check"
        let vault=KeychainVault(service:"local.aicouncil.fixture."+UUID().uuidString)
        let store=try LocalStore(root:dir,vault:vault)
        let bridge=Bridge(store:store,root:dir)
        for version in ["v9.1.0","v24.3.2","v24.11.1","unrelated"] {
            try fm.createDirectory(at:dir.appendingPathComponent(".nvm/versions/node/"+version+"/bin"),withIntermediateDirectories:true)
        }
        let userBins=Agent.searchPath(home:dir)
        let versions=userBins.filter{$0.contains("/.nvm/versions/")}.map{URL(fileURLWithPath:$0).deletingLastPathComponent().lastPathComponent}
        try check(versions==["v24.11.1","v24.3.2","v9.1.0"],"Node version order or unrelated directory")
        try check(userBins.contains(dir.appendingPathComponent("Library/pnpm").path),"Per-user package manager")
        // A discussion must never consume a folder grant or run in a project directory.
        bridge.folders["discussion-check"]=dir.resolvingSymlinksInPath()
        try await rejected("discussion folder"){
            _ = try await bridge.execute("run",["provider":"codex","prompt":"Local guard check","purpose":"discuss","folder":"discussion-check"])
        }
        try check(bridge.folders.removeValue(forKey:"discussion-check") != nil,"Discussion consumed a project grant")
        var keyId:String?
        defer {
            if let keyId {try? vault.put(Secrets(),id:keyId)}
            try? fm.removeItem(at:dir)
        }
        var form:Object=["name":"Contract API","icon":"custom","base":url+"/","wire":"chat","key":"bad","verify":true,"models":["contract-a"]]
        try await rejected("invalid key"){_ = try await bridge.execute("add",form)}
        try check(store.providers.isEmpty,"Failed verify created provider")
        form["key"]=key
        form["headers"]=[["name":"X-Org","value":"private-placeholder"]]
        let models=try await bridge.execute("discover",form) as? [String]
        try check(models==["contract-a","contract-b"],"discovery")
        for (model,reason) in [("forbidden-model","Model.AccessDenied"),("forbidden-budget","Arrearage"),("forbidden-quota","AllocationQuota.FreeTierOnly"),("forbidden-other","HTTP 403")] {
            var denied=form
            denied["models"]=[model]
            do {
                _=try await bridge.execute("add",denied)
                throw CheckError("Saved denied model")
            }catch let failure as Failure{
                try check(failure.message.contains(reason) && !failure.message.contains("fixture-private-token"),"Scoped access errors")
            }
            try check(store.providers.isEmpty,"403 created provider after successful model discovery")
        }
        print("PASS · model list followed by denied inference, redacted provider errors, no failed saves")
        form["includeCapabilities"]=true
        let catalog=try await bridge.execute("discover",form) as! Object
        try check(catalog.object("efforts")["contract-b"] as? [String]==["low","high"] && catalog.object("efforts")["contract-a"]==nil,"Incorrect model-specific effort")
        form["efforts"]=catalog.object("efforts")
        form["models"]=["contract-a","contract-b","contract-a"]
        let api=try await bridge.execute("add",form) as! Object
        keyId=api.string("id")
        let id=keyId!
        try check(api.flag("hasSecret") && !api.string("checked").isEmpty && !id.isEmpty,"Verified record missing")
        try check(!api.flag("agent") && api["key"]==nil && api["headers"]==nil,"Wrong permissions or credentials disclosed")
        let metadata=try String(contentsOf:dir.appendingPathComponent("providers.json"),encoding:.utf8)
        try check(!metadata.contains(key) && !metadata.contains("private-placeholder"),"Plaintext credential")
        let secrets=try vault.get(id)
        try check(secrets.key==key && secrets.headers["x-org"]=="private-placeholder","Keychain round trip")
        try await verifyLink(bridge,store.providers.first(where:{$0.id==id})!,secrets,in:dir)
        var changes = [Bool]()
        bridge.languageChanged = { changes.append($0) }
        var looks=[String]()
        bridge.appearanceChanged = {looks.append($0)}
        let chineseState:Object = ["prefs":["language":"zh-Hans","room":"orbit","appearance":"light","accent":"#29aed0","finish":"mist"],"meetings":[],"logs":[]]
        _ = try await bridge.execute("saveState",chineseState)
        _ = try await bridge.execute("saveState",chineseState)
        try check(changes == [true],"Language change did not refresh the menu exactly once")
        try check(looks==["light"],"No repeated appearance updates")
        let fresh=try LocalStore(root:dir,vault:vault)
        let bridge2=Bridge(store:fresh,root:dir)
        bridge2.prepareWindow()
        try check(bridge2.appearance=="light","Apply stored appearance before rendering")
        let handoff=dir.appendingPathComponent("resume-seats.json")
        let legacy=try await bridge2.execute("add",["name":"Qwen API","icon":"qwen","base":url,
                                                  "wire":"chat","verify":false,"models":["contract-a"]]) as! Object
        let roster:[Object]=[["id":"codex","seat":7,"model":"test-model","effort":"medium"],["name":api.string("name"),"seat":4,"planner":true],["id":"unknown","name":"Qwen","seat":0],["id":"claude","seat":-1],["name":"Qwen","seat":2]]
        try JSONSerialization.data(withJSONObject:roster).write(to:handoff)
        let bootstrap=try await bridge2.execute("bootstrap",[:]) as! Object
        let seats=bootstrap.list("resumeSeats")
        try check(seats.count==3 && seats[0].number("seat")==7 && seats[0].string("effort")=="medium" && seats[1].string("id")==id && seats[1].flag("planner"),"Existing seats and planner")
        try check(seats[2].string("id")==legacy.string("id") && seats[2].number("seat")==2,"Legacy API display name")
        try check(fresh.providers.last?.name=="Qwen API","Restoring an old label renamed the saved provider")
        _ = try await bridge2.execute("remove",["id":legacy.string("id")])
        _ = try await bridge2.execute("loaded",[:])
        try check(!fm.fileExists(atPath:handoff.path),"Handoff file not consumed")
        let secondBoot=try await bridge2.execute("bootstrap",[:]) as! Object
        try check(secondBoot.list("resumeSeats").isEmpty,"Stale handoff after restart")
        try check(bridge2.chinese && !bootstrap.string("systemLanguage").isEmpty,"Menu language did not survive relaunch")
        try check(bootstrap.object("state").object("prefs").string("room")=="orbit","Existing room preference lost")
        let savedLook=bootstrap.object("state").object("prefs")
        try check(savedLook.string("finish")=="mist" && savedLook.string("accent")=="#29aed0","Saved appearance lost")
        _ = try await bridge2.execute("saveState",["prefs":["language":"en","appearance":"system"]])
        try check(bridge2.appearance=="system","Return to system appearance")
        _ = try await bridge2.execute("saveState",["prefs":["language":"en","appearance":"unsupported"]])
        try check(bridge2.appearance=="dark","Unrecognized theme fallback")
        try check(!bridge2.chinese,"Could not return to English")
        try check(bootstrap.list("providers").contains{$0.string("id")==id},"Connection did not survive relaunch")
        var run:Object=["provider":id,"model":"contract-b","prompt":"Connection check only","purpose":"discuss"]
        let result=try await bridge2.execute("run",run) as! Object
        try check(result.string("text")=="OK" && result.number("input")==10,"response parse or key reuse failed")
        run["effort"]="high"
        run["prompt"]="Connection effort check"
        let advanced=try await bridge2.execute("run",run) as! Object
        try check(advanced.object("receipt").string("effort")=="high","Provider effort not sent")
        run["effort"]="max"
        try await rejected("Effort must be listed by the provider"){_ = try await bridge2.execute("run",run)}
        run["effort"]=""
        run["purpose"]="execute"
        try await rejected("API execution"){_ = try await bridge2.execute("run",run)}
        run["purpose"]="discuss"
        run["folder"]="untrusted"
        try await rejected("API folder"){_ = try await bridge2.execute("run",run)}
        run["folder"]=""
        run["model"]="unselected"
        try await rejected("unsupported model"){_ = try await bridge2.execute("run",run)}
        run["provider"]="codex"
        run["folder"]="invalid"
        try await rejected("no folder grant"){_ = try await bridge2.execute("run",run)}
        form["id"]=id
        form["reuseKey"]=true
        form["key"]=""
        form["headers"]=[["name":"X-Org","reuse":true]]
        form["base"]="https://example.invalid/v1"
        try await rejected("changed host"){_ = try fresh.prepare(form)}
        form["base"]=url
        form["wire"]="responses"
        try await rejected("changed protocol"){_ = try fresh.prepare(form)}
        form["wire"]="chat"
        form["name"]="New name"
        let update=try await bridge2.execute("add",form) as! Object
        try check(update.string("name")=="New name" && update.string("id")==id,"edit")
        _=try await bridge2.execute("remove",["id":id])
        try check(fresh.providers.isEmpty,"remove")
        try await rejected("Keychain removal"){_ = try vault.get(id)}
        keyId=nil
        for wire in Wire.allCases {
            let spec:Object=["name":"Transport "+wire.rawValue,"base":url+"/probe/wire-"+wire.rawValue,
                             "wire":wire.rawValue,"icon":"custom","key":wire == .ollama ? "" : key,
                             "verify":true,"models":["probe-model"]]
            let found=try await bridge2.execute("discover",spec) as? [String]
            try check(found==["probe-model"],"discover "+wire.rawValue)
            let saved=try await bridge2.execute("add",spec) as! Object
            let provider=saved.string("id")
            keyId=provider
            let reply=try await bridge2.execute("run",["provider":provider,"model":"probe-model",
                                                       "prompt":"Connection check","purpose":"discuss"]) as! Object
            try check(reply.string("text")=="OK","saved connection "+wire.rawValue)
            _=try await bridge2.execute("remove",["id":provider])
            keyId=nil
            try check(fresh.providers.isEmpty,"cleanup "+wire.rawValue)
        }
        print("PASS · discover, verify, add, discuss and delete over loopback for all five protocols")
        for address in ["http://example.net","file:///etc","https://foo@host.com","https://example.net?a=b","https://host/#foo"] {
            form["base"]=address
            try await rejected("bad endpoint"){ _ = try Endpoint.parse(form,previous:nil) }
        }
        try printWireTests()
        try isolatedProfiles(dir)
        try await agentClients(root:dir)
        print("PASS · model discovery, real HTTP, rejected and verified keys, Keychain round trip, relaunch, edit, deletion, wire formats, API execution and folder guards")
    }

    // Exercise two clients with unrelated local profiles. No client is
    // launched and both environment variable changes are process-local.
    static func isolatedProfiles(_ root: URL) throws {
        let original=ProcessInfo.processInfo.environment
        defer {
            for key in ["CODEX_HOME","CLAUDE_CONFIG_DIR"] {
                if let v=original[key] {setenv(key,v,1)} else {unsetenv(key)}
            }
        }
        let codex=Agent.builtIns.first{$0.id=="codex"}!
        let claude=Agent.builtIns.first{$0.id=="claude"}!
        for n in 1...2 {
            let folder=root.appendingPathComponent("client-\(n)")
            try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
            for key in ["CODEX_HOME","CLAUDE_CONFIG_DIR"] {setenv(key,folder.path,1)}
            let cname="codex-test-\(n)",aname="anthropic-test-\(n)"
            let level=n==1 ? "low" : "high"
            let config="model = \"\(cname)\"\nmodel_reasoning_effort = \"\(level)\"\n[projects]\nmodel = \"ignored\""
            try config.write(to:folder.appendingPathComponent("config.toml"),atomically:true,encoding:.utf8)
            let cache:Object=["models":[
                ["slug":cname,"visibility":"list","supported_reasoning_levels":[["effort":level]]] as Object,
                ["slug":"hidden-\(n)","visibility":"list","hidden":true] as Object]]
            let settings:Object=["model":"opus","env":["ANTHROPIC_DEFAULT_OPUS_MODEL":aname,"ANTHROPIC_BASE_URL":"https://gateway-\(n).example/private","ANTHROPIC_AUTH_TOKEN":"private-placeholder"]]
            let claudeFile=folder.appendingPathComponent("settings.json")
            let data=try JSONSerialization.data(withJSONObject:settings)
            try data.write(to:claudeFile)
            try JSONSerialization.data(withJSONObject:cache).write(to:folder.appendingPathComponent("models_cache.json"))
            let c=ModelMenu.local(codex)
            let a=ModelMenu.local(claude)
            try check(c.current==cname && c.ids==[ModelMenu.automatic,cname] && c.efforts[ModelMenu.automatic]==[level],"Codex profile isolation")
            try check(a.current==aname && a.route=="gateway-\(n).example","Client setting isolation")
            let value=String(decoding:try JSONSerialization.data(withJSONObject:a.json),as:UTF8.self)
            try check(!value.contains("private-placeholder") && !value.contains("/private"),"Secret or route path in model metadata")
            let after=try Data(contentsOf:claudeFile)
            try check(after==data,"Reading model choices modified client settings")
        }
        print("PASS · separate user profiles, model and effort selection, read-only config and secret filtering")
    }

    static func printWireTests() throws {
        let mimo=Endpoint(id:"test",name:"MiMo",icon:"mimo",base:"https://api.xiaomimimo.com/v1",wire:.chat,models:["unit"])
        for prompt:String? in [nil,"test"] {
            let request=try Transport.request(mimo,Secrets(key:"fixture"),prompt:prompt,model:prompt == nil ? nil : "unit")
            try check(request.value(forHTTPHeaderField:"api-key")=="fixture" &&
                      request.value(forHTTPHeaderField:"Authorization")==nil,"MiMo authentication")
        }
        for wire in Wire.allCases {
            let endpoint=Endpoint(id:"test",name:"test",icon:"test",base:"https://example.org/v1",wire:wire,models:["unit"])
            let request=try Transport.request(endpoint,Secrets(key:"fixture"),prompt:"test",model:"unit")
            let header:String,path:String,answer:Object
            switch wire {
            case .responses:
                header="Authorization";path="/responses"
                answer=["output":[["type":"message","content":[["type":"output_text","text":"OK"]]]]]
            case .chat:
                header="Authorization";path="/chat/completions"
                answer=["choices":[["message":["content":"OK"]]]]
            case .anthropic:
                header="x-api-key";path="/messages"
                answer=["content":[["type":"text","text":"OK"]]]
            case .gemini:
                header="x-goog-api-key";path="/models/unit:generateContent"
                answer=["candidates":[["content":["parts":[["thought":true,"text":"omit"],["text":"OK"]]]]]]
            case .ollama:
                header="Authorization";path="/chat"
                answer=["message":["content":"OK"]]
            }
            try check(request.url!.path=="/v1"+path && request.httpMethod=="POST","route "+wire.rawValue)
            try check(request.value(forHTTPHeaderField:header)==(header=="Authorization" ? "Bearer fixture" : "fixture"),"header "+wire.rawValue)
            if wire == .chat || wire == .responses {
                var opted=endpoint
                opted.efforts=["unit":["high"]]
                let test=try Transport.request(opted,Secrets(),prompt:"test",model:"unit",effort:"high")
                let json=try JSONSerialization.jsonObject(with:test.httpBody!) as! Object
                let level=wire == .chat ? json.string("reasoning_effort") : json.object("reasoning").string("effort")
                try check(level=="high","Effort did not reach the API")
            }
            let result=try Transport.parse(wire,answer)
            try check(result.text=="OK","body "+wire.rawValue)
        }
        for agent in Agent.builtIns where ["claude","codex","gemini"].contains(agent.id) {
            let a=try agent.prepare(prompt:"hello",folder:nil)
            let b=try agent.prepare(prompt:"hello",folder:URL(fileURLWithPath:"/tmp"))
            try check(a.0 != b.0,"No distinction between discussion and approved execution")
            let level=agent.id=="gemini" ? "" : "high"
            let target=agent.id=="gemini" ? "gemini-integration-high" : "integration-model"
            let member=try agent.configured(["model":target,"effort":level])
            for flags in [try member.standbyArgs()!,try member.prepare(prompt:"input",folder:nil).0,try member.prepare(prompt:"input",folder:URL(fileURLWithPath:"/tmp")).0] {
                try check(flags.contains("--model") && flags.contains(target),"Selected model missing on "+agent.id)
                try check(level.isEmpty || flags.joined(separator:" ").contains(level),"Effort missing on "+agent.id)
            }
            try check((try? agent.configured(["model":"--not-a-model"]))==nil,"Model flag injection")
            try check((try? agent.configured(["effort":"not-a-level"]))==nil,"Invalid effort")
            if agent.id=="claude" {
                let response=try member.parse(#"{"type":"result","result":"OK","session_id":"test-session","modelUsage":{"provider-actual":{}}}"#,diagnostic:"",status:0,pid:117)
                try check(response.receipt?.string("model")==target && response.receipt?.string("reported")=="provider-actual" && response.receipt?.number("pid")==117,"Request and response confused")
            }
        }
    }
}
