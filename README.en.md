<p align="center"><img src="public/brand/app-192.png" width="82" alt="Fandadao"></p>

# Fandadao · Different starting points, one dinner

[Try it without an account](https://heliuai.com/fandadao/?offline=1) · [Plan together](https://heliuai.com/fandadao/) · [Downloads](https://github.com/haoxiaolong1102/fandadao/releases/latest) · [中文介绍](README.md)

Three friends leave from different parts of Shanghai for a 7 p.m. dinner. A restaurant near the middle of the map may still take one person an hour to reach. Fandadao compares how long **each person** would travel and lets the group decide together. The planner currently uses a Chinese interface.

![A three-person dinner, with routes and restaurant choices](docs/screens/joined.png)

In the example above, the three starting points are Jiangning Road, Lujiazui and Jiashan Road. The group picked hot pot near Dashijie. Estimated driving times were **21, 21 and 20 minutes**, so the suggested departures were 18:39, 18:39 and 18:40. These are estimates from a test dinner. Photos are illustrative. Confirm prices and opening hours with the restaurant.

## Pick your edition

- **Web** — [sign in with Heliu](https://heliuai.com/fandadao/) and share a private invitation with up to eleven friends. Each person can choose their own starting landmark, budget, preferences and mode of travel. On iPhone and iPad, open in Safari and use Share → Add to Home Screen.
- **Desktop and Android** — get the Windows 10/11 x64 EXE, universal macOS 13+ DMG or signed Android 8+ APK from [Releases](https://github.com/haoxiaolong1102/fandadao/releases/tag/v1.1.1). Windows is unsigned. The Mac build is ad hoc signed and has not been notarized.
- **Offline** — extract the Offline ZIP and open the HTML in a desktop browser. Input your friends’ starting points yourself. Favorites are stored in the browser. There is no live traffic feed or group sync in this edition.
- **Server** — extract the Server ZIP, install Node.js 22.13+ and run `node start.cjs` from the extracted folder. No npm install is needed. Local accounts and SQLite data belong to that server.
- **Apple development** — the iOS 16+ Xcode ZIP contains a project to compile and sign. No installable IPA is included.

## Run from source

```sh
git clone https://github.com/haoxiaolong1102/fandadao.git
cd fandadao
npm ci
npm run build
npm start
```

Use Node.js 22.13+ (24 recommended). Visit [localhost](http://127.0.0.1:5173/). Use `npm run dev` for development, `npm run share` on a trusted local network, or `npm run package:offline` to generate the self-contained HTML. Run `npm test` to check the core behavior.

Local data covers 10,635 dining records in the central areas of twelve cities in China. Recommendations balance the longest journey, average travel time, time differences, budget, food preferences, reviews and weather when available. Routing works without a key. Optional live driving data needs a server-side AMap Web Service key. Estimated and simulated traffic are labelled.

Location is optional. Choose a nearby station instead of a home address. A saved starting point is visible to your group. Keep invitations private. Offline records do not automatically transfer to Heliu.

[MIT](LICENSE) covers original code. Brand rights are reserved. Map and venue data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [NOTICE](NOTICE.md) and [data sources](docs/data.md).
