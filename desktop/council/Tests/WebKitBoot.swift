import AppKit
import WebKit

/// Load the packaged frontend with a blank, non-persistent profile. This host
/// does not expose any actual clients, providers, storage or file operations.
@main @MainActor
final class WebKitBoot: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    var bootstrapped=false
    var loaded=false
    var saved=false
    var url:URL!

    static func main() {
        guard CommandLine.arguments.count==2 else { exit(2) }
        let app=NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let test=WebKitBoot()
        let site=URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true).standardizedFileURL
        test.url=site.appendingPathComponent("index.html")
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(test,contentWorld:.page,name:"council")
        let view=WKWebView(frame:NSRect(x:0,y:0,width:1280,height:800),configuration:config)
        view.navigationDelegate=test
        view.loadFileURL(test.url,allowingReadAccessTo:site)
        DispatchQueue.main.asyncAfter(deadline:.now()+30) {
            print("The bundled interface did not complete startup.")
            exit(1)
        }
        withExtendedLifetime(view) { app.run() }
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error) {
        print("Startup failed: \(error.localizedDescription)")
        exit(1)
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.standardizedFileURL == url.standardizedFileURL,
              let data=message.body as? [String:Any], let op=data["op"] as? String else { exit(1) }
        switch op {
        case "bootstrap":
            bootstrapped=true
            let profile:[String:Any]=["prefs":["language":"en","intro":false,"room":"orbit"],"logs":[],"meetings":[]]
            replyHandler(["providers":[],"state":profile,"build":"test"] as [String:Any],nil)
        case "saveState":
            guard let state=data["arg"] as? [String:Any],(state["meetings"] as? [Any])?.isEmpty==true,
                  (state["logs"] as? [Any])?.isEmpty==true else { exit(1) }
            saved=true
            replyHandler(true,nil)
        case "loaded":
            loaded=true
            replyHandler(true,nil)
        default:
            print("Unexpected operation during clean startup: \(op)")
            exit(1)
        }
        if bootstrapped && loaded && saved {
            print("PASS · packaged WebKit interface started with no clients, accounts or history")
            exit(0)
        }
    }
}
