// Optional component test adapter. Only test-owned loopback endpoints are accepted.
import Foundation
@main struct ConnectionHost {
    @MainActor static func main() async throws {
        let fm=FileManager.default
        let root=fm.temporaryDirectory.appendingPathComponent("CouncilContract-"+UUID().uuidString)
        let vault=KeychainVault(service:"local.aicouncil.check-"+UUID().uuidString)
        let store=try LocalStore(root:root,vault:vault)
        let bridge=Bridge(store:store,root:root)
        let allowed=CommandLine.arguments.last ?? ""
        guard allowed.hasPrefix("http://127.0.0.1:") else {return}
        defer {
            for p in store.providers {try? store.remove(p.id)}
            try? fm.removeItem(at:root)
        }
        while let line=readLine() {
            guard let input=try? JSONSerialization.jsonObject(with:Data(line.utf8)) as? Object else {continue}
            var output:Object=["requestID":input.string("requestID")]
            do {
                let op=input.string("op"), arg=input.object("arg")
                switch op {
                case "add","discover","testDraft":
                    guard arg.string("base")==allowed else {throw Failure("Expected the loopback test endpoint.")}
                case "bootstrap","providers","saveState","remove","loaded": break
                case "run":
                    guard store.providers.contains(where:{$0.id==arg.string("provider") && $0.base==allowed}) else {
                        throw Failure("Client calls are disabled in this test.")
                    }
                default:throw Failure("Unexpected test operation.")
                }
                output["value"]=try await bridge.execute(op,arg)
            }catch{output["error"]=error.localizedDescription}
            let raw=try JSONSerialization.data(withJSONObject:output)
            FileHandle.standardOutput.write(raw+Data([10]))
        }
    }
}
