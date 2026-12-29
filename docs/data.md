# 饭搭岛的数据来源

## 城区地图与地点

地图及餐厅摘录 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，衍生数据库按 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。可复用的压缩数据在 `public/maps` 和 `server/data`，没有包含用户位置、聊天记录或高德 API 查询结果。

所有城市的道路、轨道站点及餐厅来自 [Geofabrik 中国分区](https://download.geofabrik.de/asia/china.html) 的 2026 年 12 月 26 日 OSM 数据。上海的河道、绿地和校园等底图要素也来自该摘录。其余城市的水体、绿地、校园和铁路等图层取自 [OpenFreeMap](https://openfreemap.org/) 的 20261220_080001_pt 矢量瓦片，使用 [OpenMapTiles](https://openmaptiles.org/) 图层规范。浏览器在本地绘制地图。

| 城市 | 餐厅记录 | 道路线段组 | 轨道站点 | 区域文件 |
| --- | ---: | ---: | ---: | --- |
| 上海 | 2,005 | 26,013 | 188 | shanghai |
| 北京 | 2,441 | 26,742 | 263 | beijing |
| 广州 | 1,036 | 26,683 | 230 | guangdong |
| 深圳 | 1,017 | 24,354 | 186 | guangdong |
| 杭州 | 393 | 23,094 | 199 | zhejiang |
| 成都 | 1,293 | 16,091 | 251 | sichuan |
| 重庆 | 229 | 16,429 | 179 | chongqing |
| 武汉 | 475 | 14,377 | 211 | hubei |
| 南京 | 531 | 12,197 | 192 | jiangsu |
| 西安 | 532 | 12,657 | 185 | shaanxi |
| 长沙 | 514 | 15,583 | 136 | hunan |
| 苏州 | 169 | 15,520 | 194 | jiangsu |

餐厅合计 10,635 条，含快餐店。每城的本地数据覆盖核心城区，边界大约在预设中心以东、西各 13 公里，南、北各 12 公里。底图要素范围会因城市而异。街道、门店和营业状态可能有变化，附近地标按直线距离选择，菜系由名称和 OSM 标签推断。请直接核对店铺地址、菜品和营业时间。

### 更新数据

正常运行使用仓库内的压缩数据，无需重新下载。需要更新时，先把 Geofabrik 各区域的 PBF 文件保存到工作目录以外。下列命令会替换项目内的地图和餐厅数据，请先备份。`uv` 用于运行 Python 数据处理程序。

```sh
uv run --with osmium --with shapely python scripts/shanghai.py /path/to/shanghai-latest.osm.pbf
npx tsx scripts/city-data.ts
uv run --with osmium python scripts/roads.py /path/to/{beijing,chongqing,guangdong,hubei,hunan,jiangsu,shaanxi,sichuan,zhejiang}-latest.osm.pbf
npm run build
npm test
```

第二步制作上海之外的底图。第三步用保留路口、道路方向和名称的原始道路数据替换简化图层，并重新提取门店与地标。仅更新某一个区域的道路时，可以只执行第三步并传入那个区域文件。最新数据和打包快照的统计会有差异。重新构建并重启服务后生效。

地图数组使用相对东经 121 度、北纬 31 度的整数偏移，每单位为十万分之一度。各城市的预设集合点可在 `shared/cities.ts` 调整。内部统一使用 WGS84，在高德服务边界进行坐标转换。

## 天气、路况和评价

- 天气由 [Open-Meteo](https://open-meteo.com/en/docs) 提供，按城市中心和北京时间取当前或就餐时段的预报，最多查询 8 天。天气只在服务器缓存 15 分钟。无数据时跳过天气因素。已配置高德时可以回退到高德城市天气。
- 高德可选接入[地点搜索](https://lbs.amap.com/api/webservice/guide/api-advanced/newpoisearch)和[路径规划](https://lbs.amap.com/api/webservice/guide/api/newroute)。人均、评分、营业时间依赖门店返回的字段，驾驶路况只展示已获得的路段数据。公共交通、步行与骑行分别查询。高德返回的路线对应查询时的路况。
- 本地路径是粗略估算。道路方向、通行方式和主要连通区域参与搜索，缺失的路口、转向限制、入口和施工信息可能影响结果。模拟路况依据道路等级、距市中心的距离、时段及降水，无法反映突发拥堵。出行请使用店铺详情的[高德导航](https://lbs.amap.com/api/uri-api/guide/travel/route)并复核目的地。
- 体验局内的虚拟成员、样例分店名、评分、价格、推荐菜与投票用于演示。正式饭局不使用这些样例。每个浏览器身份每店每局可留一条评价，重复提交会更新原评价。内部评分和消费记录只对本局有效。
- 菜品与头像使用项目生成的示意图，详见[图片素材与提示词](./images.md)。
