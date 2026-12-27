import AppKit
import WebKit

final class HeaderStrip: NSView {
    override var mouseDownCanMoveWindow: Bool { true }
    override func mouseDown(with event: NSEvent) {
        if event.clickCount == 2 { window?.performZoom(nil) }
        else { window?.performDrag(with:event) }
    }
}

@main
@MainActor
final class CouncilApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate {
    static var keeper: CouncilApp?
    var window: NSWindow!
    var web: WKWebView!
    var bridge: Bridge!
    var index: URL!
    private var chinese = false
    private func applyAppearance(_ choice: String) {
        switch choice {
        case "light":
            window.appearance = NSAppearance(named:.aqua)
            window.backgroundColor = NSColor(srgbRed:0.953,green:0.961,blue:0.976,alpha:1)
        case "system":
            // Inherit macOS so WebKit can observe changes while the window is open.
            window.appearance = nil
            window.backgroundColor = .windowBackgroundColor
        default:
            window.appearance = NSAppearance(named:.darkAqua)
            window.backgroundColor = NSColor(srgbRed:0.047,green:0.055,blue:0.082,alpha:1)
        }
        web?.underPageBackgroundColor = window.backgroundColor
    }
    private func tr(_ english:String,_ simplified:String)->String {
        chinese ? simplified : english
    }
    static func main() {
        if CommandLine.arguments.dropFirst().first=="--check-installation" {
            do { try Installation.check(); return }
            catch { FileHandle.standardError.write(Data((error.localizedDescription+"\n").utf8)); exit(1) }
        }
        signal(SIGPIPE,SIG_IGN)
        let app = NSApplication.shared
        let delegate = CouncilApp()
        keeper = delegate
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        app.run()
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMenu()
        do {
            let fm = FileManager.default
            let testing = Bundle.main.bundleIdentifier == "local.aicouncil.mac.check"
            let storeURL = try fm.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:true)
                .appendingPathComponent(testing ? "AI Council Checks" : "AI Council",isDirectory:true)
            let store = try LocalStore(root:storeURL, vault:KeychainVault(service:testing ? "local.aicouncil.mac.check.providers" : "local.aicouncil.mac.providers"))
            guard let site = Bundle.main.resourceURL?.appendingPathComponent("Site",isDirectory:true) else { throw Failure("No bundled interface.") }
            index = site.appendingPathComponent("index.html")
            guard fm.fileExists(atPath:index.path) else { throw Failure("The application interface is missing.") }
            let target = NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1420,height:950)
            let width = min(1440,target.width - 52)
            let height = min(942,target.height - 48)
            window = NSWindow(contentRect:NSRect(x:0,y:0,width:width,height:height),
                styleMask:[.titled,.closable,.resizable,.miniaturizable,.fullSizeContentView],backing:.buffered,defer:false)
            window.minSize = NSSize(width:890,height:625)
            window.title = "AI Council"
            window.titleVisibility = .hidden
            window.titlebarAppearsTransparent = true
            window.isReleasedWhenClosed = false
            window.delegate = self
            window.tabbingMode = .disallowed
            window.center()
            window.setFrameAutosaveName(testing ? "AICouncilCheck" : "AICouncilMain")
            bridge = Bridge(store:store,root:index)
            bridge.window = window
            bridge.languageChanged = { [weak self] chinese in
                self?.chinese = chinese
                self?.setupMenu()
            }
            bridge.prepareWindow()
            applyAppearance(bridge.appearance)
            bridge.appearanceChanged = { [weak self] choice in self?.applyAppearance(choice) }
            let config = WKWebViewConfiguration()
            let isDay=window.effectiveAppearance.bestMatch(from:[.aqua,.darkAqua]) == .aqua
            let theme=isDay ? "light" : "dark"
            let setup="document.documentElement.dataset.theme='\(theme)'"
            config.userContentController.addUserScript(WKUserScript(source:setup,injectionTime:.atDocumentStart,forMainFrameOnly:true))
            config.websiteDataStore = .nonPersistent()
            config.preferences.javaScriptCanOpenWindowsAutomatically = false
            config.userContentController.addScriptMessageHandler(bridge, contentWorld:.page, name:"council")
            let frame = window.contentView!.bounds
            web = WKWebView(frame:frame,configuration:config)
            web.navigationDelegate = self
            web.underPageBackgroundColor = window.backgroundColor
            web.autoresizingMask = [.width,.height]
            web.allowsBackForwardNavigationGestures = false
            web.allowsMagnification = false
            window.contentView!.addSubview(web)
            let strip = HeaderStrip(frame:NSRect(x:0,y:frame.height-28,width:frame.width,height:28))
            strip.autoresizingMask = [.width,.minYMargin]
            window.contentView!.addSubview(strip)
            web.loadFileURL(index,allowingReadAccessTo:site)
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps:true)
        } catch {
            let alert = NSAlert(error:error)
            alert.messageText = tr("AI Council could not start","无法启动 AI Council")
            alert.runModal()
            NSApp.terminate(nil)
        }
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let local = navigationAction.request.url?.standardizedFileURL == index.standardizedFileURL
        decisionHandler(local && navigationAction.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        bridge.cancelAll()
        webView.reload()
    }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        let hidden = window?.isVisible != true
        window?.makeKeyAndOrderFront(nil)
        if hidden && !flag {
            web?.evaluateJavaScript("window.dispatchEvent(new Event('council-reopen'))")
        }
        return true
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard bridge?.active == true else { return .terminateNow }
        let alert = NSAlert()
        alert.messageText = tr("Stop the current request and quit?","停止当前请求并退出吗？")
        alert.informativeText = tr("An agent is still working. Saved notes will remain on this Mac. Changes already made to files won’t be undone.","智能体仍在工作。已保存的会议记录会留在这台 Mac 上，对文件所做的更改无法自动撤销。")
        alert.addButton(withTitle:tr("Keep running","继续运行"))
        alert.addButton(withTitle:tr("Stop and quit","停止并退出"))
        if alert.runModal() == .alertFirstButtonReturn { return .terminateCancel }
        bridge?.cancelAll()
        return .terminateNow
    }
    func applicationWillTerminate(_ notification: Notification) { bridge?.cancelAll() }
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        sender.orderOut(nil)
        return false
    }
    func setupMenu() {
        let menu = NSMenu()
        func group(_ title:String) -> NSMenu {
            let item = NSMenuItem()
            menu.addItem(item)
            let sub = NSMenu(title:title)
            item.submenu = sub
            return sub
        }
        func action(_ target:NSMenu,_ title:String,_ identifier:String,_ key:String,_ mods:NSEvent.ModifierFlags = .command) {
            let item = target.addItem(withTitle:title,action:#selector(dispatchMenu(_:)),keyEquivalent:key)
            item.keyEquivalentModifierMask = mods
            item.representedObject = identifier
            item.target = self
        }
        let app = group("AI Council")
        app.addItem(withTitle:tr("About AI Council","关于 AI Council"),action:#selector(NSApplication.orderFrontStandardAboutPanel(_:)),keyEquivalent:"")
        app.addItem(.separator())
        action(app,tr("Settings…","设置…"),"settings",",")
        action(app,tr("Providers","管理服务商"),"providers","2")
        action(app,tr("Add Provider…","添加服务商…"),"add","p",[.command,.shift])
        app.addItem(.separator())
        app.addItem(withTitle:tr("Hide AI Council","隐藏 AI Council"),action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:tr("Hide Others","隐藏其他应用"),action:#selector(NSApplication.hideOtherApplications(_:)),keyEquivalent:"h").keyEquivalentModifierMask = [.command,.option]
        app.addItem(withTitle:tr("Show All","全部显示"),action:#selector(NSApplication.unhideAllApplications(_:)),keyEquivalent:"")
        app.addItem(.separator())
        app.addItem(withTitle:tr("Quit AI Council","退出 AI Council"),action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let file = group(tr("File","文件"))
        action(file,tr("New Meeting","新建会议"),"new","n")
        action(file,tr("Meeting History","会议记录"),"history","y")
        file.addItem(.separator())
        file.addItem(withTitle:tr("Close Window","关闭窗口"),action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        let edit = group(tr("Edit","编辑"))
        for (label,name,key) in [(tr("Undo","撤销"),"undo:","z"),(tr("Redo","重做"),"redo:","Z"),(tr("Cut","剪切"),"cut:","x"),(tr("Copy","复制"),"copy:","c"),(tr("Paste","粘贴"),"paste:","v"),(tr("Select All","全选"),"selectAll:","a")] {
            edit.addItem(withTitle:label,action:Selector(name),keyEquivalent:key)
        }
        let view = group(tr("View","显示"))
        action(view,tr("Toggle Sidebar","切换侧边栏"),"collapse","s",[.control,.command])
        action(view,tr("Usage","用量"),"usage","3")
        view.addItem(withTitle:tr("Enter Full Screen","进入全屏幕"),action:#selector(NSWindow.toggleFullScreen(_:)),keyEquivalent:"f").keyEquivalentModifierMask = [.control,.command]
        let win = group(tr("Window","窗口"))
        win.addItem(withTitle:tr("Minimize","最小化"),action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        win.addItem(withTitle:tr("Zoom","缩放"),action:#selector(NSWindow.performZoom(_:)),keyEquivalent:"")
        NSApp.windowsMenu = win
        NSApp.mainMenu = menu
    }
    @objc func dispatchMenu(_ sender:NSMenuItem) {
        guard let name = sender.representedObject as? String else { return }
        window.makeKeyAndOrderFront(nil)
        web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('council-menu',{detail:name}))",
            arguments:["name":name],in:nil,in:.page,completionHandler:nil)
    }
}
