import Foundation

struct Answer {
    let text: String
    let input: Int
    let output: Int
    var receipt:Object?=nil
    var json: Object {
        var result:Object=["text":text,"input":input,"output":output]
        if let receipt { result["receipt"]=receipt }
        return result
    }
}

private final class SameEndpoint: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        // API keys must never follow redirects, including a custom auth header.
        completionHandler(nil)
    }
}

enum Transport {
    static let supportedEfforts=["none","minimal","low","medium","high","xhigh","max"]
    private static let client: URLSession = {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpShouldSetCookies = false
        cfg.httpCookieStorage = nil
        cfg.urlCredentialStorage = nil
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        cfg.urlCache = nil
        cfg.timeoutIntervalForResource = 450
        cfg.httpMaximumConnectionsPerHost = 6
        return URLSession(configuration:cfg,delegate:SameEndpoint(),delegateQueue:nil)
    }()

    static func request(_ endpoint: Endpoint, _ credentials: Secrets, prompt: String?, model: String?, effort: String = "", check: Bool = false) throws -> URLRequest {
        let base = try endpoint.address()
        var url = base
        var body: Object?
        if let prompt, let model {
            guard !trimmed(prompt).isEmpty, !model.isEmpty, endpoint.models.contains(model) else {
                throw Failure("Select a model from this provider and enter an agenda.")
            }
            let messages = [["role":"user","content":prompt]]
            switch endpoint.wire {
            case .chat:
                url = base.appendingPathComponent("chat/completions")
                body = ["model":model,"messages":messages,"stream":false]
            case .responses:
                url = base.appendingPathComponent("responses")
                body = ["model":model,"input":prompt,"store":false]
            case .anthropic:
                url = base.appendingPathComponent("messages")
                body = ["model":model,"messages":messages,"max_tokens":check ? 256 : 4096]
            case .gemini:
                let name = model.hasPrefix("models/") ? String(model.dropFirst(7)) : model
                guard name.range(of: "^[A-Za-z0-9_.-]+$",options: .regularExpression) != nil,
                      name != ".." && name != "." else { throw Failure("Enter a valid Gemini model ID.") }
                url = base.appendingPathComponent("models").appendingPathComponent(name + ":generateContent")
                body = ["contents":[["role":"user","parts":[["text":prompt]]]]]
            case .ollama:
                url = base.appendingPathComponent("chat")
                body = ["model":model,"messages":messages,"stream":false]
            }
            if !effort.isEmpty {
                guard endpoint.efforts?[model]?.contains(effort) == true, supportedEfforts.contains(effort) else {
                    throw Failure("The provider has not listed that effort for this model. Refresh its models or use the provider default.")
                }
                switch endpoint.wire {
                case .chat:body?["reasoning_effort"]=effort
                case .responses:body?["reasoning"]=["effort":effort]
                default:throw Failure("This protocol does not support this effort control.")
                }
            }
        } else {
            url = base.appendingPathComponent(endpoint.wire == .ollama ? "tags" : "models")
        }
        var req = URLRequest(url:url)
        req.timeoutInterval = prompt == nil ? 35 : (check ? 100 : 420)
        req.setValue("application/json",forHTTPHeaderField:"Accept")
        if let body {
            req.httpMethod = "POST"
            req.httpBody = try JSONSerialization.data(withJSONObject:body)
            req.setValue("application/json",forHTTPHeaderField:"Content-Type")
        }
        if endpoint.wire == .anthropic { req.setValue("2023-06-01",forHTTPHeaderField:"anthropic-version") }
        if !credentials.key.isEmpty {
            switch endpoint.wire {
            case .anthropic: req.setValue(credentials.key,forHTTPHeaderField:"x-api-key")
            case .gemini: req.setValue(credentials.key,forHTTPHeaderField:"x-goog-api-key")
            case .chat where endpoint.icon == "mimo" && base.host?.lowercased() == "api.xiaomimimo.com":
                // MiMo Platform uses the same key header for discovery and inference.
                guard credentials.headers["api-key"] == nil else {
                    throw Failure("Remove the custom api-key header. MiMo already uses the API key field.")
                }
                req.setValue(credentials.key,forHTTPHeaderField:"api-key")
            default: req.setValue("Bearer " + credentials.key, forHTTPHeaderField:"Authorization")
            }
        }
        for (key,value) in credentials.headers { req.setValue(value,forHTTPHeaderField:key) }
        return req
    }

    // Map only known identifiers. Arbitrary error text from a gateway can
    // echo request headers, prompts or keys, so it never crosses the bridge.
    private static func accessIssue(_ body:Object)->Failure? {
        let error=body.object("error")
        for code in [error.string("code"),body.string("code"),error.string("type")] {
            switch code.lowercased() {
            case "arrearage":
                return Failure("The provider reported a billing restriction (Arrearage). Check the account balance and billing status.")
            case "accessdenied.unpurchased":
                return Failure("The provider reports that this service is not enabled (AccessDenied.Unpurchased). Check the account linked to this key.")
            case "model.accessdenied":
                return Failure("This account cannot use the selected model (Model.AccessDenied). Check model access or choose another model.")
            case "workspace.accessdenied","endpoint.accessdenied":
                return Failure("The provider denied workspace access. Check the key, workspace and regional endpoint.")
            case "allocationquota.freetieronly":
                return Failure("The free quota for this model is exhausted (AllocationQuota.FreeTierOnly). Check the account limit or select another model.")
            case "invalidapikey","invalid_api_key":
                return Failure("The provider rejected the API key. Check the key and its region.")
            case "insufficient_quota":
                return Failure("The provider reported insufficient quota. Check the account limits.")
            default: continue
            }
        }
        return nil
    }
    private static func fetch(_ req: URLRequest) async throws -> Data {
        let data: Data
        let response: URLResponse
        do {
            (data,response) = try await client.data(for:req)
        } catch {
            if Task.isCancelled { throw CancellationError() }
            if (error as? URLError)?.code == .timedOut { throw Failure("The provider timed out. Retry or choose a different model.") }
            throw Failure("Can’t connect to the endpoint. Check the base URL, network, and TLS certificate.")
        }
        guard let http = response as? HTTPURLResponse else { throw Failure("No HTTP response from the provider.") }
        if [400,401,402,403,404,429].contains(http.statusCode),data.count<=65_536,
           let body=try? JSONSerialization.jsonObject(with:data) as? Object,let issue=accessIssue(body){
            throw issue
        }
        switch http.statusCode {
        case 200..<300: break
        case 300..<400: throw Failure("The server redirected this request. Enter the final API base URL.")
        case 401,403: throw Failure("Access denied (HTTP \(http.statusCode)). Check the key, model access and any required headers.")
        case 402: throw Failure("This account needs additional credit (HTTP 402).")
        case 404: throw Failure("Route or model not found (HTTP 404). Check the base URL, API protocol and model ID.")
        case 429: throw Failure("Rate or quota limit reached (HTTP 429). Try again later.")
        case 400,422: throw Failure("Request rejected (HTTP \(http.statusCode)). Check the model ID and API protocol.")
        default: throw Failure("The provider returned HTTP \(http.statusCode). Try again or edit the connection.")
        }
        guard data.count<=16 * 1024 * 1024 else{throw Failure("The provider response was too large.")}
        return data
    }

    // This endpoint and its credentials come exclusively from the native store.
    // Never pass through an agent-supplied URL, model override or auth header.
    static func agentCompletion(_ endpoint: Endpoint, _ credentials: Secrets, model:String,
                                payload:Object) async throws -> (data:Data,reported:String) {
        guard endpoint.wire == .chat,endpoint.models.contains(model),payload.string("model")=="selected",
              !payload.list("messages").isEmpty else {throw Failure("Invalid OpenCode model request.")}
        var req=try request(endpoint, credentials, prompt:"agent",model:model)
        let accepted:Set<String>=["messages","tools","tool_choice","parallel_tool_calls","max_tokens","max_completion_tokens",
                                 "top_p","temperature","stop","frequency_penalty","presence_penalty","response_format",
                                 "stream","stream_options","seed"]
        var body=payload.filter{accepted.contains($0.key)}
        body["model"]=model
        let stream=payload.flag("stream")
        if stream { req.setValue("text/event-stream",forHTTPHeaderField:"Accept") }
        req.httpBody=try JSONSerialization.data(withJSONObject:body)
        let data=try await fetch(req)
        try Task.checkCancellation()
        func read(_ bytes:Data) throws -> String? {
            guard let item=try? JSONSerialization.jsonObject(with:bytes) as? Object else{return nil}
            if item["error"] != nil {
                throw accessIssue(item) ?? Failure("The provider reported an error. Verify the model ID and account access.")
            }
            guard item["choices"] != nil else{return nil}
            let id=item.string("model")
            return ModelMenu.valid(id) ? id : ""
        }
        if stream {
            var reported:String?
            for line in String(decoding:data,as:UTF8.self).split(whereSeparator:{ $0.isNewline }) where line.hasPrefix("data:") {
                let entry=trimmed(String(line.dropFirst(5)))
                if entry=="[DONE]"{break}
                if let value=try read(Data(entry.utf8)),reported==nil || !value.isEmpty {reported=value}
            }
            guard let reported else{throw Failure("OpenCode requires a model that supports streamed Chat Completions.")}
            return (data,reported)
        }
        guard let reported=try read(data) else{throw Failure("Invalid OpenCode model response.")}
        return (data,reported)
    }

    private static func send(_ req: URLRequest) async throws -> Object {
        let data=try await fetch(req)
        guard let obj = try? JSONSerialization.jsonObject(with:data) as? Object else {
            throw Failure("Expected a JSON response. Check that the URL points to the API, not the website.")
        }
        if obj["error"] is Object || obj["error"] is String {
            if let issue=accessIssue(obj){throw issue}
            throw Failure("The provider reported an error. Verify the model ID and account access.")
        }
        return obj
    }

    static func discover(_ endpoint: Endpoint, _ credentials: Secrets) async throws -> Object {
        let json = try await send(request(endpoint,credentials,prompt:nil,model:nil))
        var options=[String:[String]]()
        var seen = Set<String>()
        let result: [String] = (json.list("data") + json.list("models")).compactMap { row in
            let value = row.string("id").isEmpty ? row.string("name") : row.string("id")
            let id = endpoint.wire == .gemini && value.hasPrefix("models/") ? String(value.dropFirst(7)) : value
            if let methods = row["supportedGenerationMethods"] as? [String], !methods.contains("generateContent") { return nil }
            guard !id.isEmpty,id.count<=200,!id.contains(where: \.isNewline),seen.insert(id).inserted else {return nil}
            if endpoint.wire == .chat || endpoint.wire == .responses {
                var offered=[String]()
                for field in ["supported_reasoning_efforts","supportedReasoningEfforts","supported_reasoning_levels"] {
                    if let levels=row[field] as? [String] {offered+=levels}
                    for item in row.list(field) {
                        offered += [item.string("reasoningEffort"),item.string("effort")]
                    }
                }
                let known=supportedEfforts.filter(offered.contains)
                if !known.isEmpty {options[id]=known}
            }
            return id
        }
        guard !result.isEmpty else { throw Failure("No models returned. You can enter a model ID manually.") }
        let ids=Array(result.sorted().prefix(2000)),included=Set(ids)
        return ["models":ids,"efforts":options.filter{included.contains($0.key)}]
    }

    static func parse(_ wire: Wire, _ obj: Object) throws -> Answer {
        let usage = obj.object("usage")
        var input = usage.number("input_tokens")
        var output = usage.number("output_tokens")
        var text: String = ""
        switch wire {
        case .chat:
            let message = obj.list("choices").first?.object("message") ?? [:]
            text = message.string("content")
            if text.isEmpty { text = message.list("content").map { $0.string("text") }.joined(separator:"\n") }
            input = usage.number("prompt_tokens")
            output = usage.number("completion_tokens")
        case .responses:
            text = obj.string("output_text")
            if text.isEmpty {
                text = obj.list("output").filter { $0.string("type") == "message" }.flatMap { $0.list("content") }
                    .filter { $0.string("type") == "output_text" }.map { $0.string("text") }.joined(separator:"\n")
            }
        case .anthropic:
            text = obj.list("content").filter { $0.string("type") == "text" }.map { $0.string("text") }.joined(separator:"\n")
            input += usage.number("cache_creation_input_tokens") + usage.number("cache_read_input_tokens")
        case .gemini:
            text = (obj.list("candidates").first?.object("content").list("parts") ?? [])
                .filter { !$0.flag("thought") }.map { $0.string("text") }.joined(separator:"\n")
            let counts = obj.object("usageMetadata")
            input = counts.number("promptTokenCount")
            output = counts.number("candidatesTokenCount") + counts.number("thoughtsTokenCount")
        case .ollama:
            text = obj.object("message").string("content")
            input = obj.number("prompt_eval_count")
            output = obj.number("eval_count")
        }
        guard !trimmed(text).isEmpty else { throw Failure("The model returned no text. Check the protocol or try a different text model.") }
        return Answer(text:trimmed(text),input:input,output:output)
    }
    static func invoke(_ endpoint: Endpoint, _ credentials: Secrets, prompt: String, model: String, effort: String = "", check: Bool = false) async throws -> Answer {
        let req = try request(endpoint,credentials,prompt:prompt,model:model,effort:effort,check:check)
        let raw=try await send(req)
        var answer=try parse(endpoint.wire,raw)
        answer.receipt=["type":"api","client":req.url?.host ?? "API","model":model,"protocol":endpoint.wire.rawValue]
        if !effort.isEmpty {answer.receipt?["effort"]=effort}
        let reported=raw.string("model").isEmpty ? raw.string("modelVersion") : raw.string("model")
        if ModelMenu.valid(reported){answer.receipt?["reported"]=reported}
        return answer
    }
}
