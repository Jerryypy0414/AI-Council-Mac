import Foundation
import Security

typealias Object = [String: Any]

struct Failure: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

func trimmed(_ value: String) -> String { value.trimmingCharacters(in: .whitespacesAndNewlines) }
extension Dictionary where Key == String, Value == Any {
    func string(_ key: String) -> String { (self[key] as? String) ?? "" }
    func flag(_ key: String) -> Bool { self[key] as? Bool == true }
    func object(_ key: String) -> Object { (self[key] as? Object) ?? [:] }
    func list(_ key: String) -> [Object] { self[key] as? [Object] ?? [] }
    func number(_ key: String) -> Int { self[key] as? Int ?? 0 }
}
func decode<T: Decodable>(_ raw: Any, as: T.Type) throws -> T {
    guard JSONSerialization.isValidJSONObject(raw) else { throw Failure("Invalid request.") }
    return try JSONDecoder().decode(T.self, from: JSONSerialization.data(withJSONObject: raw))
}
func object<T: Encodable>(_ value: T) throws -> Object {
    try JSONSerialization.jsonObject(with: JSONEncoder().encode(value)) as? Object ?? [:]
}
enum Wire: String, Codable, CaseIterable {
    case chat, responses, anthropic, gemini, ollama
}
struct Endpoint: Codable, Equatable {
    var id: String
    var name: String
    var icon: String
    var base: String
    var wire: Wire
    var models: [String]
    var efforts: [String:[String]]? = nil
    var hasSecret: Bool = false
    var headerNames: [String] = []
    var checked: String? = nil
    var defaultModel: String { models.first ?? "" }

    func address() throws -> URL {
        guard let u = URLComponents(string: base),
              let host = u.host?.lowercased(), !host.isEmpty, u.user == nil, u.password == nil,
              u.query == nil, u.fragment == nil,
              let scheme = u.scheme?.lowercased(),
              scheme == "https" || (scheme == "http" && ["localhost", "127.0.0.1", "::1", "[::1]"].contains(host)),
              !base.contains("\\"), !base.contains(where: \.isWhitespace),
              let url = u.url else {
            throw Failure("Enter an HTTPS base URL without credentials, query or fragment. HTTP is supported for localhost.")
        }
        return url
    }

    static func parse(_ arg: Object, previous: Endpoint?) throws -> Endpoint {
        let name = trimmed(arg.string("name"))
        guard !name.isEmpty && name.count <= 60 else { throw Failure("Add a display name of up to 60 characters.") }
        guard let wire = Wire(rawValue: arg.string("wire")) else { throw Failure("Choose a protocol.") }
        var base = trimmed(arg.string("base"))
        while base.last == "/" { base.removeLast() }
        for suffix in ["/chat/completions","/messages","/responses","/models","/chat","/tags"] where base.hasSuffix(suffix) {
            base.removeLast(suffix.count)
            break
        }
        var seen = Set<String>()
        let models = (arg["models"] as? [String] ?? []).map(trimmed).filter { !$0.isEmpty && seen.insert($0).inserted }
        guard models.count <= 250 && models.allSatisfy({ $0.count <= 200 && !$0.contains(where: \.isNewline) }) else {
            throw Failure("Select up to 250 valid model IDs.")
        }
        var endpoint = Endpoint(id: previous?.id ?? UUID().uuidString.lowercased(), name: name,
                                icon: String(arg.string("icon").prefix(32)), base: base, wire: wire, models: models)
        if (wire == .chat || wire == .responses), let offered=arg["efforts"] as? [String:[String]] {
            var valid=[String:[String]]()
            for id in models {
                guard let levels=offered[id] else {continue}
                let clean=Transport.supportedEfforts.filter(levels.contains)
                if !clean.isEmpty {valid[id]=clean}
            }
            if !valid.isEmpty {endpoint.efforts=valid}
        }
        _ = try endpoint.address()
        endpoint.checked = nil
        return endpoint
    }
}

struct Secrets: Codable, Equatable {
    var key = ""
    var headers = [String:String]()
    var isEmpty: Bool { key.isEmpty && headers.isEmpty }

    static func make(_ form: Object, existing: Secrets) throws -> Secrets {
        var value = Secrets(key: form.flag("reuseKey") ? existing.key : trimmed(form.string("key")))
        let blocked = Set(["host","connection","authorization","proxy-authorization","content-length","content-type","transfer-encoding","x-api-key","x-goog-api-key","cookie","origin","referer","user-agent","upgrade","accept-encoding"])
        guard !value.key.contains(where: \.isNewline) && value.key.count < 8192 else { throw Failure("Check your API key.") }
        for header in form.list("headers") {
            let name = trimmed(header.string("name")).lowercased()
            let data = header.flag("reuse") ? existing.headers[name] ?? "" : trimmed(header.string("value"))
            if name.isEmpty && data.isEmpty { continue }
            guard name.range(of: "^[a-z0-9-]{1,64}$",options: .regularExpression) != nil,
                  !blocked.contains(name), value.headers[name] == nil,
                  !data.isEmpty, data.count <= 4096, !data.contains(where: \.isNewline), value.headers.count < 12 else {
                throw Failure("Check your extra headers. Use unique names and values. Authentication headers are managed by the app.")
            }
            value.headers[name] = data
        }
        return value
    }
}

protocol Vault {
    func get(_ id: String) throws -> Secrets
    func put(_ value: Secrets, id: String) throws
}
struct KeychainVault: Vault {
    let service: String
    init(service: String = "local.aicouncil.mac.providers") { self.service = service }
    private func query(_ id: String) -> Object {
        [kSecClass as String:kSecClassGenericPassword, kSecAttrService as String:service, kSecAttrAccount as String:id]
    }
    func get(_ id: String) throws -> Secrets {
        var q = query(id)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &result)
        guard status == errSecSuccess, let data = result as? Data,
              let secrets = try? JSONDecoder().decode(Secrets.self,from:data) else {
            throw Failure("Cannot access this provider’s key in macOS Keychain. Unlock Keychain or edit the connection.")
        }
        return secrets
    }
    func put(_ value: Secrets, id: String) throws {
        let q = query(id)
        let status: OSStatus
        if value.isEmpty {
            status = SecItemDelete(q as CFDictionary)
            if status == errSecItemNotFound { return }
        } else {
            let change: Object = [kSecValueData as String:try JSONEncoder().encode(value)]
            let update = SecItemUpdate(q as CFDictionary, change as CFDictionary)
            if update == errSecItemNotFound {
                var create = q.merging(change) { _, b in b }
                create[kSecAttrLabel as String] = "AI Council · Provider " + String(id.prefix(8))
                create[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
                status = SecItemAdd(create as CFDictionary,nil)
            } else { status = update }
        }
        if status != errSecSuccess { throw Failure("Could not update the macOS Keychain (\(status)). No connection changes were saved.") }
    }
}

final class LocalStore {
    let root: URL
    let vault: Vault
    private(set) var providers: [Endpoint]
    private let files = FileManager.default
    init(root: URL, vault: Vault) throws {
        self.root = root
        self.vault = vault
        try files.createDirectory(at:root,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        let file = root.appendingPathComponent("providers.json")
        if files.fileExists(atPath:file.path) {
            providers = try JSONDecoder().decode([Endpoint].self,from: Data(contentsOf:file))
        } else { providers = [] }
    }
    func secrets(_ p: Endpoint) throws -> Secrets {
        try (p.hasSecret || !p.headerNames.isEmpty) ? vault.get(p.id) : Secrets()
    }
    func prepare(_ form: Object) throws -> (Endpoint, Secrets) {
        let id = form.string("id")
        let previous = providers.first { $0.id == id }
        if !id.isEmpty && previous == nil { throw Failure("This connection no longer exists.") }
        var candidate = try Endpoint.parse(form, previous:previous)
        let reuse = form.flag("reuseKey") || form.list("headers").contains { $0.flag("reuse") }
        var old = Secrets()
        if reuse {
            guard let previous, candidate.base == previous.base && candidate.wire == previous.wire else {
                throw Failure("Enter new credentials after changing the endpoint or protocol.")
            }
            old = try secrets(previous)
        }
        let credentials = try Secrets.make(form,existing:old)
        candidate.hasSecret = !credentials.key.isEmpty
        candidate.headerNames = credentials.headers.keys.sorted()
        return (candidate, credentials)
    }
    func save(_ candidate: Endpoint, credentials: Secrets) throws {
        guard !candidate.models.isEmpty else { throw Failure("Add at least one model ID.") }
        guard !providers.contains(where: { $0.id != candidate.id && $0.name.caseInsensitiveCompare(candidate.name) == .orderedSame }) else {
            throw Failure("That name is already in use. Choose another display name.")
        }
        var next = providers
        if let index = next.firstIndex(where: { $0.id == candidate.id }) { next[index] = candidate }
        else { next.append(candidate) }
        try commit(next, id:candidate.id, credentials:credentials)
    }
    func remove(_ id: String) throws {
        guard providers.contains(where: { $0.id == id }) else { throw Failure("That provider has already been removed.") }
        try commit(providers.filter { $0.id != id }, id:id, credentials: Secrets())
    }
    private func commit(_ next: [Endpoint], id:String, credentials:Secrets) throws {
        let prior = providers.first(where: { $0.id == id })
        let old = try prior.map(secrets) ?? Secrets()
        let data = try JSONEncoder().encode(next)
        if credentials != old { try vault.put(credentials,id:id) }
        do {
            try write(data,"providers.json")
            providers = next
        } catch {
            if credentials != old { try? vault.put(old,id:id) }
            throw error
        }
    }
    private func write(_ data: Data, _ name: String) throws {
        let url = root.appendingPathComponent(name)
        try data.write(to:url,options:.atomic)
        try? files.setAttributes([.posixPermissions:0o600],ofItemAtPath:url.path)
    }
    func loadState() throws -> Object {
        let url = root.appendingPathComponent("meetings.json")
        if !files.fileExists(atPath:url.path) { return [:] }
        guard let value = try JSONSerialization.jsonObject(with: Data(contentsOf:url)) as? Object else {
            throw Failure("Meeting history could not be loaded.")
        }
        return value
    }
    func saveState(_ state: Object) throws {
        guard JSONSerialization.isValidJSONObject(state) else { throw Failure("This meeting could not be saved.") }
        let data = try JSONSerialization.data(withJSONObject: state)
        guard data.count <= 96 * 1024 * 1024 else { throw Failure("Meeting history is over 96 MB. Export and delete older meetings first.") }
        try write(data,"meetings.json")
    }
}
