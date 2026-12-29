import { loadCityMap, localData } from './catalog-source'
export { loadCityMap } from './catalog-source'
import { cityByName } from '../shared/cities'
import { type Category, type Place, type Point, type Restaurant, toLocal, photoFor } from '../shared/domain'
import { distance } from '../shared/geo'

const placeCache = new Map<string, Place[]>()
function localLandmarks(city: string) {
  if (!placeCache.has(city)) {
    const { metro } = loadCityMap(city)
    placeCache.set(
      city,
      [...metro, ...localData(city).places].map(([name, x, y]) => ({ name, ...toLocal(x, y) })),
    )
  }
  return placeCache.get(city)!
}

export function localPlaces(city: string, keyword: string): Place[] {
  const base = cityByName(city).places
  if (!keyword) return base
  const all = [...base, ...localLandmarks(city)]
  const query = keyword.toLowerCase().replace(/地铁站$/, '')
  return all
    .filter((p, i) => p.name.toLowerCase().includes(query) && all.findIndex((l) => l.name === p.name) === i)
    .slice(0, 12)
}
export function nearestPlace(city: string, p: Point) {
  const list = cityByName(city).places
  return list.reduce((best, l) => (distance(l, p) < distance(best, p) ? l : best))
}
export function categoryOf(name: string): Category {
  if (/素食|纯素|蔬食|素斋|斋菜|素餐|素面|vegan|vegetarian/.test(name)) return '素食'
  if (/南国日式烧烤|铁板烧|料理屋|割烹|寿司|日式|刺身/.test(name)) return '日料'
  if (/江湖川菜|太二|麻婆|水煮鱼|川渝|巴蜀|四川|俏江南|酸菜鱼|成都菜/.test(name) && !/火锅/.test(name))
    return '川菜'
  if (
    /乡村基|华莱士|德克士|真功夫|塔斯汀|包子|肉夹馍|拌饭|吉野家|食其家|赛百味|大米先生|煎饼|凉皮|饼店|小面|汤粉|米线|烧饼|小笼|馄饨|米飯|公仔面|饺子|汤包|快食|麻辣烫|永和大王|馄饨|粉店|排骨年糕|老娘舅|麵館|小馄饨/.test(
      name,
    )
  )
    return '小吃快餐'
  if (/蟹|蒸汽海鲜|海鲜|生蚝|龙虾|海味|渔港|渔村|海產/.test(name)) return '海鲜'
  if (/浏阳|常德菜|长沙菜|毛氏红烧肉|湘菜|胡子大厨/.test(name)) return '湘菜'
  if (
    /杭帮|绿茶|桂满陇|浙江菜|绍兴菜|杭州菜|苏州菜|苏帮菜|外婆家|小南国|淮扬|老正兴|知味观|上海老饭店|新周记|宁波菜/.test(
      name,
    )
  )
    return '江浙菜'
  if (
    /避风塘|港丽|顺德|早茶|翠华|茶餐厅|烧味|点心|粤菜|唐宫|烧腊|茶楼|广东菜|潮州菜|艇仔粥|太兴|肠粉/.test(
      name,
    )
  )
    return '粤菜'
  if (/金百万|北京菜|四季民福|小吊梨汤/.test(name)) return '京菜'
  if (/达美乐|意大利|拿坡里|萨莉亚|美式西餐|意面|披萨|比萨|美式餐厅/.test(name)) return '西餐'
  if (/火锅|hot.?pot|锅底|串串|涮肉|海底捞|湊湊|呷哺|锅物/.test(name)) return '火锅'
  if (/粤|港|茶楼|广式|稻香|烧腊|点都德|广东|cantonese|陶陶居|茶餐厅|早茶/.test(name)) return '粤菜'
  if (/烤肉|烧烤|烤串|烧肉|barbecue|grill|炭火|韩式|韩国|korean/.test(name)) return '烤肉'
  if (
    /江浙|淮扬|苏帮|江南|本帮|上海菜|杭帮|上海小南国|浙菜|宁波|shangha|benbang|新白鹿|外婆家|老吉士/.test(
      name,
    )
  )
    return '江浙菜'
  if (/川|蜀|水煮|麻辣|重庆|烤鱼|酸菜鱼|sichuan/.test(name)) return '川菜'
  if (/湖南|湘|小炒|费大厨|辣椒炒|hunan/.test(name)) return '湘菜'
  if (/北京菜|京菜|烤鸭|京味|全聚德/.test(name)) return '京菜'
  if (/日本|日料|寿司|居酒屋|japanese|sushi|拉面屋|日式/.test(name)) return '日料'
  if (
    /汉堡|快餐|拉面|牛肉面|饺|面馆|小吃|小笼|生煎|小杨|沙县|馄饨|米粉|面条|快食|汤包|面庄|面家|粉面|肯德基|麦当劳|汉堡王|burger|noodle|dumpling/.test(
      name,
    )
  )
    return '小吃快餐'
  if (/牛排|西餐|pizza|比萨|披萨|italian|法国|意式|意大利|必胜客|西式/.test(name)) return '西餐'
  if (
    /家常|私厨|小厨|餐馆|饭庄|小馆|东北菜|土菜|酒楼|家宴|酒家|农家|本地菜|湖北菜|土家菜|家菜|特色菜|私房|老妈菜/.test(
      name,
    )
  )
    return '家常菜'
  return '其他'
}
export function imageFor(name: string, category: Category) {
  if (category === '素食') return 15
  if (/麦当劳|肯德基|汉堡|德克士|华莱士|塔斯汀|炸鸡|burger/i.test(name)) return 9
  if (/小笼|汤包|生煎|包子|烧卖|小点心/.test(name)) return 10
  if (/蒸饺|锅贴|饺子|水饺|馄饨|云吞/.test(name)) return 14
  if (/烧腊|烧味|烧鹅|叉烧|烧鸭|港式快餐/.test(name)) return 12
  if (category === '西餐' && !/pizza|比萨|披萨|必胜客|达美乐/i.test(name)) return 17
  if (category === '小吃快餐' && !/面|麵|粉|米线/.test(name)) return 12
  if (/日式烧烤/.test(name)) return 2
  return photoFor(category)
}
const restaurantCache = new Map<string, Restaurant[]>()
function localFood(city: string) {
  if (!restaurantCache.has(city))
    restaurantCache.set(
      city,
      localData(city).foods.map(([name, x, y, kind, address]): Restaurant => {
        const category = categoryOf((name + kind).toLowerCase()),
          point = toLocal(x, y)
        return {
          id: 'osm-' + x + '-' + y,
          name,
          city,
          ...point,
          category,
          address,
          area: nearestPlace(city, point).name,
          photo: imageFor(name, category),
          source: 'osm',
        }
      }),
    )
  return restaurantCache.get(city)!
}
export function nearbyFood(city: string, center: Point, search = '') {
  return localFood(city)
    .filter((r) => r.name.toLowerCase().includes(search.toLowerCase()))
    .map((r) => ({ r, dist: distance(center, r) }))
    .sort((a, b) => a.dist - b.dist)
    .map((v) => v.r)
}
