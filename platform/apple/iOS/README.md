# 饭搭岛 · iPhone 和 iPad 客户端

此目录是完整的 Xcode 工程，内含前端、城市及路网资源。压缩包本身无法安装到手机。最低 iOS 和 iPadOS 版本为 16。建议使用 Xcode 16 或更新的开发环境。

## 运行

在安装了 iOS SDK 的 Mac 上打开 Fandadao.xcodeproj，选择 Fandadao 方案和模拟器运行。用真机时，在 Signing & Capabilities 中选择合流的开发团队并核对 com.heliuai.fandadao 可用性。报送审核之前，由团队确认应用标识符、隐私信息和导出合规选项。没有随包分发证书、私钥和描述文件。

可在本目录使用以下命令进行无签名模拟器编译。

```sh
xcodebuild -project Fandadao.xcodeproj -scheme Fandadao -configuration Debug -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

## 检查

1. 断网打开看到上海三人饭局，改变预算，代填一名同行人后重启。确认保留四个人，试用地标、地图及收藏。
2. 在出发点编辑页按定位。先测试拒绝授权和手选地标，再在设置允许使用期间定位。在模拟器设置东经 121.45674、北纬 31.23871 应显示南京西路附近。另测试外地坐标、较差精度和切到后台。真机另检验室内外及低精度开关。
3. 个人资料内可清除设备数据。定位为一次请求，保存前可取消或重选，不申请后台定位。单机数据在本机，浏览器里的合流饭局另存。
4. 「进入联网版」先检查合流正式入口，服务就绪后打开系统浏览器。联网版使用合流账号。生成的开发包内，地图许可和餐厅数据说明见 DATA.md。

软件包内 Resources/www 由饭搭岛源码的 npm run build 产生。需要换新版本时使用原仓库 scripts/platform/ios.sh 重新生成，不要把 signed IPA 或签名材料放入此目录。
