import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config=UISceneConfiguration(name:"饭搭岛",sessionRole:session.role)
        config.delegateClass=DiningScene.self
        return config
    }
}

final class DiningScene: UIResponder, UIWindowSceneDelegate {
    var window:UIWindow?
    func scene(_ scene:UIScene,willConnectTo session:UISceneSession,options connectionOptions:UIScene.ConnectionOptions) {
        guard let scene=scene as? UIWindowScene else{return}
        let app=UIWindow(windowScene:scene)
        app.overrideUserInterfaceStyle = .dark
        app.rootViewController=DiningController()
        window=app
        app.makeKeyAndVisible()
    }
    func sceneDidEnterBackground(_ scene: UIScene) {
        (window?.rootViewController as? DiningController)?.pause()
    }
}

final class DiningController: UIViewController {
    private let site=DiningWeb(home:DiningWeb.offlineURL)
    private var browser: WKWebView!
    override var preferredStatusBarStyle:UIStatusBarStyle { .lightContent }
    override func viewDidLoad(){
        super.viewDidLoad()
        view.backgroundColor=UIColor(red:11/255,green:14/255,blue:20/255,alpha:1)
        guard let folder=Bundle.main.url(forResource:"www",withExtension:nil) else{
            issue("缺少本机饭局页面，请检查安装包。")
            return
        }
        browser=WKWebView(frame:.zero,configuration:site.configure(folder:folder))
        browser.isOpaque=false
        browser.backgroundColor=view.backgroundColor
        browser.scrollView.contentInsetAdjustmentBehavior = .never
        browser.scrollView.backgroundColor=view.backgroundColor
        browser.translatesAutoresizingMaskIntoConstraints=false
        browser.allowsBackForwardNavigationGestures=false
        view.addSubview(browser)
        let safe=view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            browser.leadingAnchor.constraint(equalTo:safe.leadingAnchor),
            browser.trailingAnchor.constraint(equalTo:safe.trailingAnchor),
            browser.topAnchor.constraint(equalTo:safe.topAnchor),
            browser.bottomAnchor.constraint(equalTo:safe.bottomAnchor)
        ])
        site.onProblem={ [weak self] message in self?.issue(message) }
        site.load(browser)
    }
    func pause(){site.resolveLocation(["error":2])}
    private func issue(_ message:String){
        DispatchQueue.main.async{[weak self] in
            guard let self=self, self.presentedViewController==nil else{return}
            let sheet=UIAlertController(title:"饭搭岛",message:message,preferredStyle:.alert)
            sheet.addAction(UIAlertAction(title:"重试",style:.default){[weak self] _ in
                guard let self=self,let browser=self.browser else{return}
                self.site.load(browser)
            })
            self.present(sheet,animated:true)
        }
    }
}
