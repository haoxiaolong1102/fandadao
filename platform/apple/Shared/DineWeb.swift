import Foundation
import WebKit
import CoreLocation
#if os(iOS)
import UIKit
#else
import AppKit
#endif

/// Only files shipped in the application can be returned by the mobile scheme.
final class DiningAssets: NSObject, WKURLSchemeHandler {
    let folder: URL
    init(_ directory: URL) { folder = directory.standardizedFileURL }
    private let mimes = [
        "html":"text/html", "js":"text/javascript", "css":"text/css", "png":"image/png",
        "svg":"image/svg+xml", "webp":"image/webp", "webmanifest":"application/manifest+json",
        "gz":"application/gzip", "json":"application/json", "woff2":"font/woff2", "txt":"text/plain"
    ]
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.scheme == "fdd-app", url.host == "local",
              url.user == nil, url.password == nil, url.port == nil,
              task.request.httpMethod == "GET", !url.path.contains(".."),
              url.path.range(of: #"^/[A-Za-z0-9_/.-]+$"#,options:.regularExpression) != nil
        else { task.didFailWithError(URLError(.badURL));return }
        let file = folder.appendingPathComponent(String(url.path.dropFirst())).standardizedFileURL.resolvingSymlinksInPath()
        guard file.path.hasPrefix(folder.resolvingSymlinksInPath().path+"/"),let mime = mimes[file.pathExtension],
              let bytes = try? Data(contentsOf:file,options:.mappedIfSafe)
        else {task.didFailWithError(URLError(.fileDoesNotExist));return}
        let headers = [
            "Content-Type":mime+(mime.hasPrefix("text/") ? "; charset=utf-8":""),
            "Content-Length":String(bytes.count),
            "Cache-Control":"no-store",
            "Access-Control-Allow-Origin":"*",
            "X-Content-Type-Options":"nosniff",
            "Content-Security-Policy":"default-src 'self' fdd-app://local; base-uri 'none'; object-src 'none'; form-action 'self'; script-src 'self' fdd-app://local; style-src 'self' fdd-app://local; style-src-attr 'unsafe-inline'; img-src 'self' fdd-app://local data: blob:; connect-src 'self' fdd-app://local; frame-ancestors 'none'"
        ]
        guard let response=HTTPURLResponse(url:url,statusCode:200,httpVersion:"HTTP/1.1",headerFields:headers)
        else {task.didFailWithError(URLError(.cannotParseResponse));return}
        task.didReceive(response)
        task.didReceive(bytes)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

@MainActor
final class DiningWeb: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate, @preconcurrency CLLocationManagerDelegate {
    static let offlineURL=URL(string:"fdd-app://local/index.html")!
    static let onlineURL=URL(string:"https://heliuai.com/fandadao/")!
    let home: URL
    var onReady: ((WKWebView)->Void)?
    var onProblem: ((String)->Void)?
    private var location: CLLocationManager?
    private var locationReply: ((Any?,String?)->Void)?
    private var deadline: Timer?
    private var acquiring=false
    private var checkingOnline=false
    private let externalHosts:Set<String>=["heliuai.com","uri.amap.com","www.openstreetmap.org","openmaptiles.org","open-meteo.com","download.geofabrik.de","openfreemap.org"]
    #if os(macOS)
    private var downloads = Set<WKDownload>()
    #endif

    init(home: URL){ self.home=home }
    func configure(folder: URL?, isolated: Bool = false)-> WKWebViewConfiguration {
        let config=WKWebViewConfiguration()
        if isolated { config.websiteDataStore = .nonPersistent() }
        config.preferences.javaScriptCanOpenWindowsAutomatically=false
        config.applicationNameForUserAgent="Fandadao/1.1"
        if let folder = folder {config.setURLSchemeHandler(DiningAssets(folder),forURLScheme:"fdd-app")}
        config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"position")
        config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"openOnline")
        return config
    }
    func load(_ view: WKWebView) {
        view.navigationDelegate=self
        view.uiDelegate=self
        view.load(URLRequest(url:home))
    }
    private func trusted(_ url: URL?) -> Bool {
        guard let url=url, url.scheme==home.scheme,url.host==home.host,url.port==home.port,
              url.user==nil,url.password==nil else {return false}
        return url.path==home.path || (home.scheme=="http" && url.path=="/index.html")
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!) {
        if trusted(webView.url) {onReady?(webView)}
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
        if (error as NSError).code != NSURLErrorCancelled { onProblem?("页面暂时无法加载，请重试。") }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){webView.reload()}
    private func openExternal(_ url:URL) {
        guard url.scheme=="https",let host=url.host,externalHosts.contains(host),url.port==nil,url.user==nil,url.password==nil else{return}
        #if os(iOS)
        UIApplication.shared.open(url)
        #else
        NSWorkspace.shared.open(url)
        #endif
    }
    func webView(_ webView: WKWebView,decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url=navigationAction.request.url
        if trusted(url) && navigationAction.targetFrame?.isMainFrame==true {decisionHandler(.allow);return}
        #if os(macOS)
        if navigationAction.shouldPerformDownload,let url=url,url.scheme=="blob",
           url.absoluteString.hasPrefix("blob:http://127.0.0.1:\(home.port ?? 0)/"),trusted(webView.url) {
            decisionHandler(.download);return
        }
        #endif
        if let url=url, trusted(webView.url) {openExternal(url)}
        decisionHandler(.cancel)
    }
    func webView(_ webView:WKWebView, createWebViewWith configuration:WKWebViewConfiguration,
                 for navigationAction:WKNavigationAction,windowFeatures:WKWindowFeatures)->WKWebView? {
        if trusted(webView.url),let url=navigationAction.request.url {openExternal(url)}
        return nil
    }

    func userContentController(_ userContentController: WKUserContentController,didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?,String?) -> Void) {
        guard message.frameInfo.isMainFrame, trusted(message.webView?.url) else {replyHandler(nil,"仅限饭搭岛使用");return}
        if message.name=="openOnline", message.body as? String=="open",!checkingOnline {
            checkingOnline=true
            let url=DiningWeb.onlineURL.appendingPathComponent("health.json")
            var request=URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:6)
            request.httpShouldHandleCookies=false
            let session=URLSession(configuration:.ephemeral)
            session.dataTask(with:request) { data,response,_ in
                let value=data.flatMap { try? JSONSerialization.jsonObject(with:$0) as? [String:Any] }
                let valid=(response as? HTTPURLResponse)?.statusCode==200 && response?.url==url &&
                        value?["app"] as? String=="fandadao" && value?["identity"] as? String=="heliu"
                DispatchQueue.main.async { [weak self] in
                    self?.checkingOnline=false
                    if valid { self?.openExternal(DiningWeb.onlineURL) }
                    replyHandler(valid,nil)
                }
            }.resume()
            session.finishTasksAndInvalidate()
            return
        }
        guard message.name=="position",(message.body as? [String:String])?["task"]=="locate",
              locationReply==nil else {replyHandler(["error":2],nil);return}
        locationReply=replyHandler
        let manager=CLLocationManager()
        location=manager
        manager.desiredAccuracy=kCLLocationAccuracyHundredMeters
        manager.delegate=self
        setDeadline(145)
        if manager.authorizationStatus == .notDetermined {
            manager.requestWhenInUseAuthorization()
        }else{ evaluateAuthorization(manager) }
    }
    private func setDeadline(_ seconds:TimeInterval){
        deadline?.invalidate()
        deadline=Timer.scheduledTimer(withTimeInterval:seconds,repeats:false) { [weak self] _ in
            DispatchQueue.main.async { self?.resolveLocation(["error":3]) }
        }
    }
    func locationManagerDidChangeAuthorization(_ manager:CLLocationManager){evaluateAuthorization(manager)}
    private func evaluateAuthorization(_ manager:CLLocationManager){
        guard manager===location,locationReply != nil else{return}
        switch manager.authorizationStatus {
        case .denied,.restricted: resolveLocation(["error":1])
        case .notDetermined: return
        default:
            if !acquiring {
                acquiring=true
                setDeadline(12)
                manager.requestLocation()
            }
        }
    }
    func locationManager(_ manager:CLLocationManager,didUpdateLocations locations:[CLLocation]) {
        guard manager===location,let fix=locations.last,fix.horizontalAccuracy>=0 else{return}
        resolveLocation(["longitude":fix.coordinate.longitude,"latitude":fix.coordinate.latitude,
                         "accuracy":fix.horizontalAccuracy,"time":fix.timestamp.timeIntervalSince1970*1000])
    }
    func locationManager(_ manager:CLLocationManager,didFailWithError error:Error){
        if manager===location {resolveLocation(["error":(error as? CLError)?.code == .denied ? 1:2])}
    }
    func resolveLocation(_ result:[String:Any]){
        let cb=locationReply
        locationReply=nil
        deadline?.invalidate()
        deadline=nil
        location?.delegate=nil
        location?.stopUpdatingLocation()
        location=nil
        acquiring=false
        cb?(result,nil)
    }
}

#if os(macOS)
extension DiningWeb: WKDownloadDelegate {
    func webView(_ webView: WKWebView,navigationAction: WKNavigationAction,didBecome download: WKDownload){
        downloads.insert(download)
        download.delegate=self
    }
    func download(_ download: WKDownload,decideDestinationUsing response:URLResponse,suggestedFilename:String,
                  completionHandler:@escaping(URL?)->Void){
        guard let mime=response.mimeType,["image/png","image/jpeg"].contains(mime) else{
            completionHandler(nil);downloads.remove(download);return
        }
        let panel=NSSavePanel()
        panel.nameFieldStringValue="饭搭岛邀请卡."+(mime=="image/png" ? "png":"jpg")
        panel.canCreateDirectories=true
        panel.begin { answer in completionHandler(answer == .OK ? panel.url:nil) }
    }
    func downloadDidFinish(_ download:WKDownload){downloads.remove(download)}
    func download(_ download: WKDownload,didFailWithError error:Error,resumeData:Data?){downloads.remove(download)}
}
#endif
