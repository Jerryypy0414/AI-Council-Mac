import Foundation

extension Integration {
    /// Drive both sides of the per-turn relay without a paid API or an installed CLI.
    @MainActor static func verifyLink(_ bridge:Bridge, _ api:Endpoint, _ secrets:Secrets, in dir:URL) async throws {
        let base:Object=["id":"opencode","provider":"opencode","apiId":api.id,"apiBase":api.base,
                         "model":"contract-b","prompt":"Connection check","purpose":"discuss"]
        for edit in [["id":"codex","provider":"codex"],["apiId":"removed"],["model":"invalid"],
                     ["apiBase":api.base+"/changed"],["apiBase":""],["effort":"high"]] {
            let data=base.merging(edit){ _,new in new }
            for operation in ["seat","run"] {
                do {
                    _ = try await bridge.execute(operation,data)
                    throw CheckError("Invalid saved API accepted")
                } catch let error as Failure {
                    try check(error.message.contains("saved API or model is unavailable"),"Route validation must precede client launch")
                }
            }
        }
        let relay=try OpenCodeLink(endpoint:api,model:"contract-b",secrets:secrets)
        defer {relay.close()}
        let profile=try await relay.open()
        let env=try profile.prepare(in:dir.appendingPathComponent("Private profile"),editable:false)
        let config=try String(contentsOfFile:env["OPENCODE_CONFIG"]!,encoding:.utf8)
        let material=config+env.values.joined(separator:" ")
        try check(env["COUNCIL_TICKET"]==profile.ticket && !profile.ticket.isEmpty,"Missing temporary credential")
        try check(!material.contains(secrets.key) && !material.contains("private-placeholder") &&
                  !config.contains(profile.ticket) && !config.contains(api.base),"Provider data leaked into client profile")
        let decoded=try JSONSerialization.jsonObject(with:Data(config.utf8)) as! Object
        try check(env["OPENCODE_DISABLE_PROJECT_CONFIG"]=="1" && decoded.string("model")==OpenCodeProfile.model,"Incorrect model profile")
        try check(decoded.object("permission").string("*")=="deny" && decoded.object("agent").object("title").flag("disable"),"Unexpected tool or title generation permission")
        let session=URLSession(configuration:.ephemeral)
        defer {session.invalidateAndCancel()}
        func send(_ ticket:String, model:String="selected", path:String="chat/completions", stream:Bool=false) async throws -> (Int,String) {
            var req=URLRequest(url:URL(string:"http://127.0.0.1:\(profile.port)/v1/\(path)")!,timeoutInterval:5)
            req.httpMethod="POST"
            req.setValue("Bearer "+ticket,forHTTPHeaderField:"Authorization")
            req.setValue("application/json",forHTTPHeaderField:"Content-Type")
            let data:Object=["model":model,"messages":[["role":"user","content":"Connection check"]],
                             "stream":stream,"user":"client-only","baseURL":"client-only"]
            req.httpBody=try JSONSerialization.data(withJSONObject:data)
            let (body,response)=try await session.data(for:req)
            return ((response as! HTTPURLResponse).statusCode,String(decoding:body,as:UTF8.self))
        }
        for (code,body) in [try await send("unrelated"),try await send(profile.ticket,model:"contract-a"),
                            try await send(profile.ticket,path:"models")] {
            try check(code==400 && !body.contains(profile.ticket) && !body.contains(secrets.key),"Unauthorized request or credential disclosure")
        }
        try check(relay.completed==0 && relay.issue==nil,"Invalid request reached upstream")
        let (code,body)=try await send(profile.ticket)
        try check(code==200 && body.contains("OK") && relay.completed==1,"Chat completion via saved connection")
        let (streamCode,streamBody)=try await send(profile.ticket,stream:true)
        try check(streamCode==200 && streamBody.contains("LINK_OK") && streamBody.contains("[DONE]"),"Stream relay")
        try check(relay.reported=="contract-b-served" && relay.completed==2,"Reported model receipt")
        print("PASS · OpenCode routing, per-turn credentials, saved headers, second model, JSON and streamed replies")
    }
}
