# 构建与复测

## 开发环境

- Web、离线与服务版使用 Node.js 22.13 或更新版本和 npm。推荐 Node.js 24。请保留锁文件，用 `npm ci` 安装。进程默认监听本机，源码版的开发服务器在项目根目录启动。
- `npm run dev` 启动带热重载的本地页面。`npm run build` 生成前端并检查类型，`npm start` 启动生产服务。前端默认会请求同源 API。只想在没有后端的环境使用时，请选择下文的单文件版。
- 将 `.env.example` 复制为 `.env` 可以配置 `PORT`、`DB_PATH` 和可选的 `AMAP_WEB_KEY`。连接高德需要申请对应 Web 服务权限。不得将服务密钥放入前端变量、Git 仓库或截图。
- 本地体验使用 SQLite。只在可信的同一私有网络里使用 `npm run share`。独立服务器部署和备份见[自托管版说明](../platform/server/README.md)。

## 可直接分发的两个版本

```sh
npm ci
npm run package:offline
npm run package:server
```

文件输出到 `output/packages/`。离线版是内嵌 12 城数据的独立 HTML，发布时可与使用说明及许可压缩为 ZIP。服务版是包含静态资源和服务程序的 ZIP，解压后在其目录执行 `node start.cjs` 即可。请始终从新生成的文件分发，切勿压缩启动过的服务目录。

## 客户端

下列脚本面向 macOS 构建主机。先执行 `npm run bundle`，再选需要的平台。客户端使用同一套 Web 资源。桌面版打包的 Node 二进制在下载后按脚本内的 SHA-256 校验。

| 命令 | 输出 | 其他依赖 |
| --- | --- | --- |
| `npm run package:windows` | x64 EXE | NSIS、7-Zip、Python 3、curl |
| `npm run package:mac` | Apple 芯片与 Intel 通用 DMG | macOS 13+、Swift、macOS SDK、ImageMagick、系统磁盘与签名工具 |
| `npm run package:android` | Android 8+ APK | Android SDK Platform 35、Build Tools 35.0.0、JDK、OpenSSL、zip。设置 `ANDROID_HOME` |
| `npm run package:ios` | iPhone 和 iPad Xcode 工程 ZIP | Swift、XcodeGen、ImageMagick。原生编译与签名还需完整 Xcode 和 iOS SDK |

Android 首次构建会生成独立的签名材料，默认位置是用户目录的 `.local/share/fandadao/android-signing/`。可通过 `DINE_ANDROID_SIGNING_DIR` 指定私有目录。务必将其加密备份在项目以外的地方，不要随包分发。自签的 APK 不可直接覆盖其他人签名的版本。对外分发衍生版本时应更换标识符和品牌。详见 [iOS 工程说明](../platform/apple/iOS/README.md)。

`npm run package:all` 串行生成所有平台，比较 Web 资源、桌面服务与原生工程源文件。`npm run verify:packages` 使用本地四个原生包和 `SHA256SUMS.txt` 复测。四个原生文件的本地校验表与 GitHub 发布页覆盖全部资产的校验表范围不同。

## 验证

```sh
npm test
npx playwright install chromium webkit
npm run verify
npm run package:offline
npm run test:offline
npm run package:server
npm run test:server
```

`verify` 含类型检查、构建、单元测试、多人流程、30 种视口、12 城、模拟定位和 PWA 离线测试。`test:offline` 在浏览器断网状态下从本地文件开始，验证换城、代填、收藏与重开。`test:server` 把 ZIP 解压到新目录，使用临时数据库测试注册、候选、访问边界和重启后登录。

构建运行包后，在 Mac 上可使用 `npm run test:desktop` 核对打包前的桌面服务。局域网测试需要一个可用的私有网卡。上述检查不能替代真实设备 GPS、系统签名、实地路况、各平台应用商店审核或真实验证码投递。

## 目录

- `src/` 放浏览器界面、地图渲染、权限与本机记录。
- `shared/` 放城市预设、会面点计算与饭局数据类型。
- `server/` 放选店、个人口味、路网、天气、外部服务、本机账号及 SQLite。
- `public/maps/` 与 `server/data/` 放可独立使用的压缩地图和店铺数据。
- `platform/` 与 `scripts/platform/` 放各端应用、安装器和构建脚本。
