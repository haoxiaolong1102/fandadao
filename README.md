<p align="center"><img src="public/brand/app-192.png" width="86" alt="饭搭岛的笑脸碗与定位标志"></p>

<h1 align="center">饭搭岛 · Fandadao</h1>
<p align="center"><strong>各自出发，一起开饭。</strong><br>把朋友们的出发点放上同一张地图，选一家谁都不用绕太远的餐厅。</p>
<p align="center"><a href="https://heliuai.com/fandadao/?offline=1"><strong>免登录试用</strong></a>　·　<a href="https://heliuai.com/fandadao/">发起饭局</a>　·　<a href="https://heliuai.com/toolkit/fandadao">星爵工具台</a>　·　<a href="https://github.com/haoxiaolong1102/fandadao/releases/latest">下载各版本</a>　·　<a href="README.en.md">English</a></p>

周五下班，群里说好七点吃火锅。小满在江宁路，小陈在陆家嘴，阿南在嘉善路。有人提了家常去的店，才发现其中一位要多开半小时车。

**饭搭岛让大家先看每个人的路，再选今晚的店。** 发起人定下时间和预算，朋友用链接或二维码入局。各自选一个方便公开的出发点，填好想吃的菜和交通方式。饭搭岛每次给出三家候选，列出每个人要走多久。投完票，发起人定店，大家就能看到各自几点出门。

![三位朋友在上海选餐厅。地图标出起点、候选门店和用时，右侧列出推荐理由及投票入口](docs/screens/joined.png)

## 一顿大家都赶得上的晚饭

在这场上海测试饭局里，三人约在 **19:00** 见面，预算每人 **150 元以内**。首批候选有月圆火锅、王宝和酒家和渝信川菜。大家选了大世界附近的月圆火锅。

| 谁从哪里出发 | 预计驾车 | 建议出门 |
| --- | ---: | ---: |
| 小满 · 江宁路 | 21 分钟 | 18:39 |
| 小陈 · 陆家嘴 | 21 分钟 | 18:39 |
| 阿南 · 嘉善路 | 20 分钟 | 18:40 |

<p align="center">
<img width="31%" alt="选址，比较三人的预计用时" src="docs/screens/joined-phone.png">
<img width="31%" alt="投票，从三家店里选一家" src="docs/screens/votes-phone.png">
<img width="31%" alt="定店后，每个人都有自己的出发时间" src="docs/screens/plan-phone.png">
</p>

这顿饭的最长与最短行程只差一分钟。图中为测试数据和本地路网估算，菜品图片为示意。标记「价格待确认」的店尚无可靠人均数据，请在决定前核对营业时间和价格。赶上晚高峰或要停车，可以提前出发。

## 选一个适合你的版本

| 我想怎么用 | 入口 | 使用方式 |
| --- | --- | --- |
| 先试一下 | [浏览器体验局](https://heliuai.com/fandadao/?offline=1) | 无需登录，试着换出发点、预算和菜系。记录留在当前浏览器。 |
| 和异地出发的朋友一起选 | [合流联网版](https://heliuai.com/fandadao/) | 登录后发起饭局，把局内链接发到群里。支持 2–12 人，各自投票。 |
| iPhone 或 iPad 日常使用 | [Safari 网页版](https://heliuai.com/fandadao/) | 用 Safari 打开，点「分享 → 添加到主屏幕」。 |
| 安卓手机 | [Android 8+ · APK](https://github.com/haoxiaolong1102/fandadao/releases/download/v1.1.1/Fandadao-1.1.1-Android.apk) | 已签名。可离线规划，点「进入联网版」与朋友同步。 |
| Windows 电脑 | [Windows 10 / 11 x64 · EXE](https://github.com/haoxiaolong1102/fandadao/releases/download/v1.1.1/Fandadao-1.1.1-Windows-x64.exe) | 本机或同一局域网使用。安装包未做 Authenticode 签名。 |
| 苹果电脑 | [macOS 13+ · 通用 DMG](https://github.com/haoxiaolong1102/fandadao/releases/download/v1.1.1/Fandadao-1.1.1-macOS-universal.dmg) | Apple 芯片与 Intel 双架构。本地签名，未做 Apple 公证。 |
| 不装软件，带走整份地图 | [离线单文件 · ZIP](https://github.com/haoxiaolong1102/fandadao/releases/download/v1.1.1/Fandadao-1.1.1-Offline.zip) | 解压后用桌面浏览器打开 HTML。可代填同行人，无需服务器。 |
| 自己运行多人服务 | [自托管版 · ZIP](https://github.com/haoxiaolong1102/fandadao/releases/download/v1.1.1/Fandadao-1.1.1-Server.zip) | 安装 Node.js 后运行 `node start.cjs`，无需 npm 安装依赖。[启动说明](platform/server/README.md) |
| 开发 iOS 原生版 | [iOS 16+ · Xcode 工程](https://github.com/haoxiaolong1102/fandadao/releases/download/v1.1.1/Fandadao-1.1.1-iOS-Xcode.zip) | 需在 Xcode 中编译和签名。尚未提供可直接安装的 IPA。 |

[全部文件与 SHA-256](https://github.com/haoxiaolong1102/fandadao/releases/tag/v1.1.1) · [使用说明](docs/guide.md) · [版本更新](CHANGELOG.md)

## 饭搭岛怎样选店

- **先找大家都方便的区域。** 同时考虑平均用时、走得最久的那个人和大家的时间差。步行、公交、骑行、驾车可以混搭。想早点开饭就选「用时最短」，想少让一位朋友赶路就选「路程均衡」。
- **再按这一桌的喜好筛选。** 有人把人均上限从 150 元改成 100 元，全组就按更低的有效上限筛选已知价格。结合口味、同桌评价和天气调整排序。也可以自己提名一家店。
- **给出能比较的选择。** 本地近邻模型匹配口味，对初筛后的候选逐人计算路程。每批展示三家，可换一批。支持聊天、投票、重新选店、出发安排和饭后评价。

本地数据含 **12 座城市核心区的 10,635 条餐饮记录**。覆盖上海、北京、广州、深圳、杭州、成都、重庆、武汉、南京、西安、长沙和苏州。[查看每座城市的范围和数据来源](docs/data.md)。

默认不需要大模型或地图密钥。联网服务可获取城市天气。高德地点和实时驾车路况需要另配 Web 服务权限，只有取得有效路况才标记为高德路况。离线版使用本地资料，估算时间和模拟路况仅供选店参考。

## 从源码运行

准备 Node.js 22.13 或更新版本和 npm，推荐 Node.js 24。仓库已含本地地图和餐厅数据。

```sh
git clone https://github.com/haoxiaolong1102/fandadao.git
cd fandadao
npm ci
npm run build
npm start
```

打开 [http://127.0.0.1:5173/](http://127.0.0.1:5173/)。日常开发用 `npm run dev`。在信任的同一 Wi-Fi 下，停止本机服务后运行 `npm run share` 即可让朋友扫码加入。需要在手机浏览器用定位时，请使用 HTTPS，也可以手选公共地标。

[构建、测试与发布](docs/build.md) · [参与开发](CONTRIBUTING.md) · [产品与数据边界](NOTICE.md)

## 位置由你决定

只有点「使用手机定位」时才请求一次位置。坐标保留三位小数。**保存后，饭局成员能看到出发点**，不想透露住址时可以选附近的地铁站。邀请链接只发给同桌朋友。单机记录、本地服务器账号和合流账号各自独立，单机记录不会自动上传。

## 开源与署名

[MIT](LICENSE) 适用于本项目原创程序代码。饭搭岛和合流的名称、标志及品牌权益由权利人保留。地图和餐厅数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，衍生数据库按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。详见[许可与署名](NOTICE.md)。
