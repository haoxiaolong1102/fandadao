import AppKit
import WebKit

@main
@MainActor
final class App: NSObject, NSApplicationDelegate, NSWindowDelegate {
    static func main(){
        let app=NSApplication.shared
        let delegate=App()
        app.delegate=delegate
        app.setActivationPolicy(delegate.verify ? .accessory:.regular)
        withExtendedLifetime(delegate){app.run()}
    }
    private let mobileTest=CommandLine.arguments.contains("--verify-mobile")
    private var verify:Bool { mobileTest || CommandLine.arguments.contains("--verify-desktop") }
    private let resources=Bundle.main.resourceURL!.appendingPathComponent("runtime",isDirectory:true)
    private let child=Process()
    private let keepAlive=Pipe()
    private let output=Pipe()
    private var window:NSWindow!
    private var browser:WKWebView!
    private var controller:DiningWeb!
    private var scratch:URL?
    private var stopping=false
    private var openPage=false
    private var alertShown=false
    private var checkRunning=false
    private var checkEnded=false
    private var targetPort:Int {verify ? 47977:47832}

    func applicationDidFinishLaunching(_ notification: Notification) {
        if verify {
            DispatchQueue.main.asyncAfter(deadline:.now()+26){[weak self] in
                self?.endCheck(false,"Native view timed out")
            }
        }
        makeMenus()
        if mobileTest { showWeb();return }
        startService()
    }
    private func makeMenus() {
        let bar=NSMenu()
        func menu(_ title:String)->NSMenu{
            let child=NSMenu(title:title)
            let item=bar.addItem(withTitle:title,action:nil,keyEquivalent:"")
            bar.setSubmenu(child,for:item)
            return child
        }
        let app=menu("饭搭岛")
        app.addItem(withTitle:"关于饭搭岛",action:#selector(NSApplication.orderFrontStandardAboutPanel(_:)),keyEquivalent:"")
        app.addItem(.separator())
        app.addItem(withTitle:"隐藏饭搭岛",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:"退出饭搭岛",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let edit=menu("编辑")
        for (title,task,key) in [("撤销","undo:","z"),("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
            edit.addItem(withTitle:title,action:Selector(task),keyEquivalent:key)
        }
        let view=menu("窗口")
        view.addItem(withTitle:"刷新",action:#selector(refresh),keyEquivalent:"r").target=self
        view.addItem(withTitle:"最小化",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        view.addItem(withTitle:"关闭窗口",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        NSApp.mainMenu=bar
    }
    @objc func refresh(){browser?.reload()}
    private func startService(){
        #if arch(arm64)
        let arch="arm64"
        #else
        let arch="x64"
        #endif
        child.executableURL=Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("node-"+arch)
        child.currentDirectoryURL=resources
        child.arguments=[resources.appendingPathComponent("start.cjs").path,verify ? "test":"mac"]
        var env=ProcessInfo.processInfo.environment
        for key in ["NODE_OPTIONS","NODE_PATH","DINE_DESKTOP_PORT","DINE_TEST_HOME","NODE_REPL_EXTERNAL_MODULE","NODE_V8_COVERAGE"] {env.removeValue(forKey:key)}
        if verify {
            let temp=FileManager.default.temporaryDirectory.appendingPathComponent("fdd-qa-"+UUID().uuidString,isDirectory:true)
            scratch=temp
            env["DINE_TEST_HOME"]=temp.path
            env["DINE_DESKTOP_PORT"]=String(targetPort)
            env["NO_WEATHER"]="1"
            env.removeValue(forKey:"AMAP_WEB_KEY")
        }
        child.environment=env
        child.standardInput=keepAlive
        child.standardOutput=output
        child.terminationHandler={ [weak self] service in
            DispatchQueue.main.async{
                guard let self=self,!self.stopping else{return}
                self.issue(service.terminationStatus==4 ? "端口 47832 已被占用。请关闭冲突的服务，再打开饭搭岛。":"本机饭局服务已停止。请重新打开饭搭岛。")
            }
        }
        do{try child.run()}catch{issue("无法启动本机饭局服务，请确认安装完整。");return}
        let reader=output.fileHandleForReading
        DispatchQueue.global(qos:.userInitiated).async{
            let reply=String(data:reader.availableData,encoding:.utf8)?.trimmingCharacters(in:.whitespacesAndNewlines)
            DispatchQueue.main.async{
                if reply=="READY http://127.0.0.1:\(self.targetPort)" && self.child.isRunning && !self.stopping {self.showWeb()}
            }
        }
        DispatchQueue.main.asyncAfter(deadline:.now()+18){
            if !self.openPage && !self.stopping {self.issue("本机饭局服务暂时没有响应。请重新打开饭搭岛。")}
        }
    }
    private func showWeb(){
        guard !openPage else{return}
        openPage=true
        let home=mobileTest ? DiningWeb.offlineURL:URL(string:"http://127.0.0.1:\(targetPort)/")!
        controller=DiningWeb(home:home)
        controller.onProblem={ [weak self] message in self?.issue(message) }
        if verify { controller.onReady={ [weak self] view in self?.inspect(view) } }
        let config=controller.configure(folder:mobileTest ? resources.appendingPathComponent("www"):nil, isolated:verify)
        if verify{
            let debug=WKUserScript(source:"window.testIssues=[];window.addEventListener('error',e=>testIssues.push(e.message||e.target?.src||'resource'),true);window.addEventListener('unhandledrejection',e=>testIssues.push(String(e.reason)));",injectionTime:.atDocumentStart,forMainFrameOnly:true)
            config.userContentController.addUserScript(debug)
        }
        let frame=mobileTest ? NSMakeRect(0,0,390,844):NSMakeRect(0,0,1340,854)
        window=NSWindow(contentRect:frame,styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.delegate=self
        window.title="饭搭岛"
        window.appearance=NSAppearance(named:.darkAqua)
        window.isReleasedWhenClosed=false
        window.contentMinSize=NSSize(width:365,height:570)
        window.backgroundColor=NSColor(srgbRed:0.043,green:0.055,blue:0.078,alpha:1)
        browser=WKWebView(frame:frame,configuration:config)
        browser.underPageBackgroundColor=window.backgroundColor
        window.contentView=browser
        if !verify {
            if let bounds=NSScreen.main?.visibleFrame {
                window.setContentSize(NSSize(width:min(1420,bounds.width*0.92),height:min(930,bounds.height*0.9-32)))
            }
            window.center()
            window.setFrameAutosaveName("Fandadao-Window")
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps:true)
        } else {window.orderBack(nil)}
        controller.load(browser)
    }
    private func inspect(_ view: WKWebView){
        guard !checkRunning else{return}
        checkRunning=true
        func evaluate(_ attempt:Int){
            view.evaluateJavaScript("""
              JSON.stringify({n:document.querySelectorAll('.restaurant-card').length,
              members:document.querySelectorAll('.person-marker').length,
              width:document.documentElement.scrollWidth<=innerWidth+1,
              bridge:!!window.webkit?.messageHandlers?.position,
              assets:[...document.images].every(img=>img.complete&&img.naturalWidth>0),
              problems:window.testIssues||[],content:document.body.innerText.slice(0,110)})
              """){ [weak self] value,error in
                guard let self=self,!self.checkEnded else{return}
                let text=(value as? String) ?? (error?.localizedDescription ?? "no result")
                let info=text.data(using:.utf8).flatMap{try? JSONSerialization.jsonObject(with:$0) as? [String:Any]}
                let ok=(info?["n"] as? Int ?? 0)>0 && (info?["members"] as? Int)==3 &&
                       info?["bridge"] as? Bool==true && info?["width"] as? Bool==true &&
                       info?["assets"] as? Bool==true && (info?["problems"] as? [String])?.isEmpty==true
                if ok || attempt>25 {self.endCheck(ok,text);return}
                DispatchQueue.main.asyncAfter(deadline:.now()+0.4){evaluate(attempt+1)}
            }
        }
        evaluate(0)
    }
    private func endCheck(_ pass:Bool,_ description:String){
        guard verify,!checkEnded else{return}
        checkEnded=true
        print((pass ? "PASS":"FAIL")+(mobileTest ? " WKWebView local scheme ":" WKWebView desktop ")+description)
        finish()
        fflush(stdout)
        exit(pass ? 0:1)
    }
    private func issue(_ message:String){
        if verify {endCheck(false,message);return}
        if alertShown || stopping {return}
        alertShown=true
        let alert=NSAlert()
        alert.messageText="饭搭岛"
        alert.informativeText=message
        alert.runModal()
        NSApp.terminate(nil)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{true}
    func applicationWillTerminate(_ notification:Notification){finish()}
    private func finish(){
        if stopping{return}
        stopping=true
        try? keepAlive.fileHandleForWriting.close()
        if child.isRunning {child.terminate();child.waitUntilExit()}
        if let scratch=scratch {try? FileManager.default.removeItem(at:scratch)}
    }
}
