import Foundation
import Network

/// A per-turn OpenCode home. Only a short-lived loopback credential enters the
/// child environment. The API key and custom headers stay on the Council side.
struct OpenCodeProfile {
    static let model="council/selected"
    let port:UInt16
    let ticket:String
    let upstreamModel:String
    func prepare(in root:URL,editable:Bool) throws -> [String:String] {
        let home=root.appendingPathComponent("profile",isDirectory:true)
        let config=home.appendingPathComponent(".config/opencode",isDirectory:true)
        let file=config.appendingPathComponent("opencode.json")
        let fm=FileManager.default
        try fm.createDirectory(at:config,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        let provider:Object=["npm":"@ai-sdk/openai-compatible","name":"AI Council",
            "options":["apiKey":"{env:COUNCIL_TICKET}","baseURL":"http://127.0.0.1:\(port)/v1"],
            "models":["selected":["name":"Selected for this meeting","tool_call":true]]]
        var permission=["*":"deny"]
        if editable {permission["read"]="ask";permission["edit"]="ask"}
        let json:Object=["model":Self.model,"small_model":Self.model,"enabled_providers":["council"],
                         "provider":["council":provider],"agent":["title":["disable":true]],"permission":permission,"autoupdate":false,"share":"disabled"]
        // Keep the wildcard rule first. OpenCode processes narrower permission rules in order.
        try JSONSerialization.data(withJSONObject:json,options:.sortedKeys).write(to:file,options:.atomic)
        let path=Agent.path.joined(separator:":")
        return ["HOME":home.path,"CFFIXED_USER_HOME":home.path,"PATH":path,"LANG":"en_US.UTF-8",
                "XDG_CONFIG_HOME":home.path+"/.config","XDG_DATA_HOME":home.path+"/.local/share",
                "XDG_CACHE_HOME":home.path+"/.cache","XDG_STATE_HOME":home.path+"/.local/state",
                "TMPDIR":root.path+"/","OPENCODE_CONFIG":file.path,"OPENCODE_DISABLE_PROJECT_CONFIG":"1",
                "OPENCODE_DISABLE_AUTOUPDATE":"1","OPENCODE_DISABLE_MODELS_FETCH":"1",
                "OPENCODE_DISABLE_DEFAULT_PLUGINS":"1","OPENCODE_DISABLE_CLAUDE_CODE":"1",
                "OPENCODE_DISABLE_LSP_DOWNLOAD":"1","OPENCODE_DISABLE_EXTERNAL_SKILLS":"1",
                "COUNCIL_TICKET":ticket,"NO_PROXY":"127.0.0.1,localhost"]
    }
}

/// A single, narrowly scoped completion endpoint for one OpenCode subprocess.
/// It has no general proxy, file, discovery, or configuration API. The upstream
/// URL, model and headers are fixed before the client is launched.
@MainActor
final class OpenCodeLink {
    let endpoint:Endpoint
    let model:String
    private let secrets:Secrets
    private let ticket=UUID().uuidString+UUID().uuidString
    private let listener:NWListener
    private var startup:CheckedContinuation<OpenCodeProfile,Error>?
    private var startupTimer:Task<Void,Never>?
    private var peers=[ObjectIdentifier:Peer]()
    private var closed=false
    private(set) var reported=""
    private(set) var completed=0
    private(set) var issue:Failure?
    private final class Peer {
        let socket:NWConnection
        var input=Data()
        var work:Task<Void,Never>?
        init(_ socket:NWConnection){self.socket=socket}
    }
    init(endpoint:Endpoint,model:String,secrets:Secrets) throws {
        guard endpoint.wire == .chat,endpoint.models.contains(model),ModelMenu.valid(model) else{
            throw Failure("Choose a saved Chat Completions model for OpenCode.")
        }
        _ = try endpoint.address()
        self.endpoint=endpoint
        self.model=model
        self.secrets=secrets
        let params=NWParameters.tcp
        params.requiredLocalEndpoint = .hostPort(host:"127.0.0.1",port:.any)
        params.requiredInterfaceType = .loopback
        listener=try NWListener(using:params)
    }
    private func ready(_ profile:OpenCodeProfile?) {
        guard let callback=startup else{return}
        startup=nil
        startupTimer?.cancel();startupTimer=nil
        if let profile {callback.resume(returning:profile)}
        else{callback.resume(throwing:Failure("Could not open the local connection for OpenCode."))}
    }
    func open() async throws -> OpenCodeProfile {
        try Task.checkCancellation()
        return try await withTaskCancellationHandler(operation:{
            try await withCheckedThrowingContinuation { continuation in
                startup=continuation
                listener.stateUpdateHandler={ [weak self] state in
                    Task { @MainActor in
                        guard let self,!self.closed else{return}
                        switch state {
                        case .ready:
                            if let port=self.listener.port?.rawValue {self.ready(OpenCodeProfile(port:port,ticket:self.ticket,upstreamModel:self.model))}
                            else {self.ready(nil)}
                        case .failed,.cancelled:self.ready(nil)
                        default:break
                        }
                    }
                }
                listener.newConnectionHandler={ [weak self] client in
                    Task { @MainActor in
                        guard let self,!self.closed,self.peers.count<8 else{client.cancel();return}
                        self.accept(client)
                    }
                }
                startupTimer=Task{[weak self] in
                    do{try await Task.sleep(nanoseconds:5_000_000_000)}catch{return}
                    self?.ready(nil)
                }
                listener.start(queue:.main)
            }
        },onCancel:{[weak self] in Task { @MainActor in self?.close() }})
    }
    func close() {
        if closed{return}
        closed=true
        ready(nil)
        listener.cancel()
        for id in Array(peers.keys){drop(id)}
    }
    private func drop(_ id:ObjectIdentifier) {
        guard let peer=peers.removeValue(forKey:id) else{return}
        peer.work?.cancel()
        peer.socket.cancel()
    }
    private func accept(_ client:NWConnection) {
        let id=ObjectIdentifier(client)
        let peer=Peer(client)
        peers[id]=peer
        client.stateUpdateHandler={ [weak self] state in
            if case .failed=state {Task { @MainActor in self?.drop(id) }}
        }
        client.start(queue:.main)
        peer.work=Task{[weak self] in
            do{try await Task.sleep(nanoseconds:12_000_000_000)}catch{return}
            self?.drop(id)
        }
        receive(id)
    }
    private func receive(_ id:ObjectIdentifier) {
        peers[id]?.socket.receive(minimumIncompleteLength:1,maximumLength:65536) { [weak self] bytes,_,end,error in
            Task { @MainActor in
                guard let self,let peer=self.peers[id] else{return}
                guard error==nil,let bytes,!bytes.isEmpty else{self.drop(id);return}
                peer.input.append(bytes)
                do {
                    if let payload=try self.parse(peer.input) {
                        peer.work?.cancel()
                        peer.input=Data()
                        peer.work=Task { [weak self] in await self?.forward(id,payload) }
                    }else if !end{self.receive(id)}
                    else{self.drop(id)}
                }catch{self.respond(id,ok:false)}
            }
        }
    }
    func parse(_ data:Data) throws -> Object? {
        let invalid=Failure("Invalid OpenCode model request.")
        guard let boundary=data.range(of:Data("\r\n\r\n".utf8)) else{
            if data.count>16_384 {throw invalid}
            return nil
        }
        guard boundary.lowerBound<=16_384,
              let head=String(data:data[..<boundary.lowerBound],encoding:.utf8) else{throw invalid}
        let lines=head.components(separatedBy:"\r\n")
        guard lines.first=="POST /v1/chat/completions HTTP/1.1" else{throw invalid}
        var fields=[String:String]()
        for line in lines.dropFirst() {
            let pair=line.split(separator:":",maxSplits:1)
            guard pair.count==2 else{throw invalid}
            let name=String(pair[0]).lowercased()
            guard fields[name]==nil else{throw invalid}
            fields[name]=trimmed(String(pair[1]))
        }
        guard let port=listener.port?.rawValue,fields["host"]=="127.0.0.1:\(port)",
              fields["authorization"]=="Bearer "+ticket,fields["transfer-encoding"]==nil,
              let content=fields["content-type"]?.lowercased(),content.hasPrefix("application/json"),
              let value=fields["content-length"],let size=Int(value),(1...8_388_608).contains(size) else{throw invalid}
        let body=data[boundary.upperBound...]
        if body.count<size{return nil}
        guard body.count==size,let payload=try? JSONSerialization.jsonObject(with:body) as? Object,
              payload.string("model")=="selected",!payload.list("messages").isEmpty else{throw invalid}
        return payload
    }
    private func forward(_ id:ObjectIdentifier,_ payload:Object) async {
        guard !closed,peers[id] != nil,!Task.isCancelled else{return}
        do {
            let response=try await Transport.agentCompletion(endpoint,secrets,model:model,payload:payload)
            try Task.checkCancellation()
            completed+=1
            if !response.reported.isEmpty {reported=response.reported}
            respond(id,ok:true,data:response.data,stream:payload.flag("stream"))
        }catch{
            if Task.isCancelled{return}
            issue=error as? Failure ?? Failure("OpenCode could not reach the selected API.")
            respond(id,ok:false)
        }
    }
    private func respond(_ id:ObjectIdentifier,ok:Bool,data:Data?=nil,stream:Bool=false){
        guard let peer=peers[id] else{return}
        let body=data ?? Data(#"{"error":{"message":"The selected model request failed."}}"#.utf8)
        let mime=stream ? "text/event-stream" : "application/json"
        let status=ok ? "200 OK" : "400 Bad Request"
        var packet=Data("HTTP/1.1 \(status)\r\nContent-Type: \(mime)\r\nContent-Length: \(body.count)\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".utf8)
        packet.append(body)
        peer.socket.send(content:packet,completion:.contentProcessed{[weak self] _ in
            Task { @MainActor in self?.drop(id) }
        })
    }
}
