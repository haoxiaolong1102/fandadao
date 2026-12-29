import {
  budgetOf,
  effectiveLow,
  dateInChina,
  getPlanKey,
  feedback,
  type Choice,
  type Room,
  type Trip,
  type Plan,
  type Weather,
  type Restaurant,
  type Point,
} from '../shared/domain'
import { distance } from '../shared/geo'
import { groupAffinities } from './taste'
import { examples } from './demo'
import { nearbyFood } from './locations'
import { getWeather, hasAmap, restaurantsAmap, routeAmap } from './providers'
import { meetingFor, offlineTrips } from './routes'

export function eligible(room: Room, r: Restaurant) {
  const high = budgetOf(room)
  if (room.cuisines.length && !room.cuisines.includes(r.category)) return false
  const price = feedback(room.reviews, r).price
  return !price || (!(high && price > high) && price >= effectiveLow(room.low, high))
}
function priceFit(r: Restaurant, room: Room) {
  // Use the category only for coarse ranking of unpriced restaurants.
  // These priors are never displayed as a restaurant's price.
  if (feedback(room.reviews, r).price) return 1
  const typical = {
    火锅: 110,
    粤菜: 95,
    烤肉: 120,
    江浙菜: 90,
    川菜: 75,
    湘菜: 65,
    小吃快餐: 30,
    京菜: 140,
    西餐: 125,
    日料: 150,
    素食: 65,
    海鲜: 150,
    家常菜: 75,
    其他: 70,
  }[r.category]
  const high = budgetOf(room) || Infinity
  return typical < effectiveLow(room.low, high) || typical > high ? -1 : 0
}
export function scoreChoice(
  room: Room,
  restaurant: Restaurant,
  trips: Trip[],
  weather: Weather | null,
  affinity?: number,
): Choice {
  const minutes = trips.map((t) => t.minutes)
  const avg = minutes.reduce((a, b) => a + b, 0) / minutes.length
  const min = Math.min(...minutes),
    max = Math.max(...minutes)
  const delay = trips.reduce((n, t) => n + t.delay, 0) / trips.length
  const likes = room.members.filter((m) => m.tastes.includes(restaurant.category)).length
  const weatherFit = Boolean(
    weather &&
    (((weather.rain || weather.temp <= 12) && restaurant.category === '火锅') ||
      (weather.temp >= 30 && ['粤菜', '江浙菜', '日料'].includes(restaurant.category))),
  )
  const { rating, price } = feedback(room.reviews, restaurant)
  const preference = (affinity ?? likes / room.members.length) * 8.6
  const fast = restaurant.category === '小吃快餐'
  const wantQuick =
    room.cuisines.includes('小吃快餐') || likes > 0 || (!!budgetOf(room) && budgetOf(room) <= 55)
  // Prefer sit-down places for a group dinner. Keep fast food available at
  // small budgets and when the group explicitly wants it.
  const typeAdjustment =
    restaurant.source !== 'osm'
      ? 0
      : restaurant.category === '其他'
        ? -3.5
        : fast && !wantQuick
          ? -4.2
          : /麦当劳|肯德基|必胜客|汉堡王|赛百味|达美乐|德克士|塔斯汀|华莱士/.test(restaurant.name) &&
              !wantQuick
            ? -1.75
            : 0
  const cost =
    0.46 * avg +
    0.39 * max +
    0.15 * (max - min) +
    (room.avoid ? 0.28 : 0) * delay +
    (weather?.rain ? 0.1 * max : 0)
  const quality = rating == null ? 0 : (rating - 4) * 10
  const score =
    80 +
    typeAdjustment +
    quality +
    preference +
    3 * priceFit(restaurant, room) +
    (weatherFit ? 2.7 : 0) -
    cost
  const reason = room.extra.some((r) => r.id === restaurant.id)
    ? '饭友提名'
    : weatherFit
      ? weather?.rain
        ? '雨天适合'
        : '天气合适'
      : trips.length > 1 && max - min <= 6
        ? '路程均衡'
        : likes > 0
          ? likes + ' 人爱吃'
          : !price
            ? trips.length > 1
              ? '最长 ' + max + ' 分钟'
              : '离我较近'
            : (rating ?? 0) >= 4.7
              ? '口碑好'
              : '预算内'
  return {
    restaurant,
    trips,
    avg: Math.round(avg),
    min,
    max,
    delay: Math.round(delay),
    score: Math.round(score * 100) / 100,
    reason,
    weatherFit,
  }
}

function uniqueRestaurants(list: Restaurant[]) {
  const seen = new Set<string>()
  return list.filter((r) => {
    if (seen.has(r.id)) return false
    seen.add(r.id)
    return true
  })
}

async function getCandidates(room: Room, center: Point) {
  if (room.final) return { list: [room.final], notice: undefined }
  const demo = room.city === '上海' && room.demo
  let notice: string | undefined,
    list: Restaurant[] = []
  if (hasAmap()) {
    // AMap accepts one keyword per nearby search. Bound concurrency and
    // elapsed time but don't silently drop cuisines after the third choice.
    const queries = room.cuisines.length ? [...room.cuisines] : ['']
    const groups: Restaurant[][] = []
    let index = 0
    const started = Date.now()
    await Promise.all(
      Array.from({ length: Math.min(3, queries.length) }, async () => {
        while (index < queries.length && Date.now() - started < 4100) {
          const i = index++
          groups[i] = await restaurantsAmap(room.city, center, queries[i]).catch(() => [])
        }
      }),
    )
    list = uniqueRestaurants(groups.flat())
    if (!list.length) notice = '高德未返回可用餐厅，已使用本地数据'
    else {
      const missing = room.cuisines.filter(
        (cat) => !list.some((r) => r.category === cat && eligible(room, r)),
      )
      const few = list.filter((r) => eligible(room, r)).length < 3
      if (few || missing.length) {
        const local = nearbyFood(room.city, center).filter(
          (r) => distance(center, r) < 8 && (few || missing.includes(r.category)),
        )
        list.push(
          ...local.filter((r) => !list.some((hit) => hit.name === r.name && distance(r, hit) < 0.15)),
        )
      }
    }
  }
  if (!list.length) {
    const includeSamples =
      demo &&
      (!room.cuisines.length || room.cuisines.every((cat) => examples.some((e) => e.category === cat)))
    list = includeSamples
      ? examples
      : demo
        ? [...examples, ...nearbyFood(room.city, center)]
        : nearbyFood(room.city, center)
    if (!includeSamples)
      list = list.filter(
        (r) =>
          distance(center, r) < 12 &&
          !/食堂|职工餐厅|内部餐厅|员工餐厅|教工餐厅|学生餐厅|机关餐厅|教工之家|斋堂|校区|清真餐厅[（(]内部|^餐厅$|^饭店$|^快餐$|^酒吧$|^西餐厅$/.test(
            r.name,
          ),
      )
  }
  return { list: uniqueRestaurants([...room.extra, ...list]), notice }
}
export async function recommend(
  room: Room,
  weatherRequest: Weather | null | Promise<Weather | null>,
): Promise<Plan> {
  const center = meetingFor(room)
  const budget = budgetOf(room)
  const [{ list, notice }, weather] = await Promise.all([getCandidates(room, center), weatherRequest])
  const extras = new Set(room.extra.map((r) => r.id))
  const available = list.filter((r) => room.final || eligible(room, r))
  const affinities = groupAffinities(room, list)
  const prior = (r: Restaurant) =>
    distance(r, center) -
    (extras.has(r.id) ? 1000 : 0) -
    priceFit(r, room) * 2 -
    (r.category !== '其他' && r.category !== '小吃快餐' ? 1.1 : 0) -
    (affinities.get(r.category) ?? 0) * 2.2
  const priorities = new Map(available.map((r) => [r.id, prior(r)]))
  const candidates = available.sort((a, b) => priorities.get(a.id)! - priorities.get(b.id)!).slice(0, 40)
  const matrix = room.members.map((m) =>
    offlineTrips(m, candidates, room.time, weather?.rain ?? false, room.avoid),
  )
  let choices = candidates
    .map((r, i) =>
      scoreChoice(
        room,
        r,
        matrix.map((row) => row[i]),
        weather,
        affinities.get(r.category),
      ),
    )
    .sort((a, b) => b.score - a.score)
  let live = false,
    warning = notice
  const now = Date.now()
  const canUseCurrent =
    room.date === dateInChina() && Date.parse(room.date + 'T' + room.time + ':00+08:00') > now - 2 * 3600e3
  if (hasAmap() && !canUseCurrent && !notice) warning = '非当前用餐时段，行程为本地估算'
  if (hasAmap() && canUseCurrent && choices.length && !notice) {
    const liveSet = [...choices]
      .sort((a, b) => Number(extras.has(b.restaurant.id)) - Number(extras.has(a.restaurant.id)))
      .slice(0, Math.max(3, Math.floor(18 / room.members.length)))
    const jobs = liveSet.flatMap((c) =>
      room.members.map((m, i) => async () => {
        try {
          c.trips[i] = await routeAmap(m, c.restaurant, room.avoid)
        } catch {
          /* A single unavailable mode should not erase other routes. */
        }
      }),
    )
    const start = Date.now()
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (jobs.length && Date.now() - start < 7500) await jobs.shift()!()
      }),
    )
    const exact = liveSet.flatMap((c) => c.trips).filter((t) => t.source === 'amap').length
    live = exact > 0
    if (exact < liveSet.length * room.members.length)
      warning = live ? '部分路线使用本地估算' : '高德路线暂不可用，行程为估算值'
    choices = choices
      .map((c) => scoreChoice(room, c.restaurant, c.trips, weather, affinities.get(c.restaurant.category)))
      .sort((a, b) => b.score - a.score)
  }
  // Diversify each batch: avoid sending a group to three branches of the same
  // chain or three doorways of one mall when comparable alternatives exist.
  const ranked: Choice[] = []
  // Nominations are always visible, even if the algorithm would rank them
  // below the 15 suggestions. Keep the most recent at the front.
  for (const nomination of room.extra) {
    const index = choices.findIndex((c) => c.restaurant.id === nomination.id)
    if (index !== -1) ranked.push(choices.splice(index, 1)[0])
  }
  const chain = (s: string) => s.split(/[（(]/)[0].trim()
  const favorDistinct = (r: Restaurant) =>
    ranked.some((x) => chain(x.restaurant.name) === chain(r.name)) ? 9 : 0
  while (choices.length && ranked.length < 15) {
    const batch = ranked.slice(ranked.length - (ranked.length % 3))
    const utility = (c: Choice) => {
      const r = c.restaurant
      return (
        c.score -
        favorDistinct(r) -
        batch.reduce((loss, p) => {
          const o = p.restaurant
          return (
            loss +
            (r.category === o.category ? 3 : 0) +
            (r.name === o.name ? 10 : 0) +
            (distance(r, o) < 0.45 ? 6 : 0)
          )
        }, 0)
      )
    }
    // Compare the verified candidates with one another first. Otherwise a
    // low offline estimate could beat all the trips actually checked in traffic.
    const coverage = (c: Choice) =>
      live && ranked.length < 3 ? c.trips.filter((t) => t.source === 'amap').length : 0
    let next = 0
    for (let i = 1; i < choices.length; i++) {
      const diff = coverage(choices[i]) - coverage(choices[next])
      if (diff > 0 || (!diff && utility(choices[i]) > utility(choices[next]))) next = i
    }
    ranked.push(choices.splice(next, 1)[0])
  }
  if (ranked.length > 1) {
    const first = ranked[0]
    if (first.trips.length > 1 && first.max - first.min <= 8 && !extras.has(first.restaurant.id))
      first.reason = '路程均衡'
    for (const [i, c] of ranked.entries()) {
      if (i % 3 !== 0 && c.reason === '路程均衡')
        c.reason = c.max === c.min ? '用时相同' : '相差 ' + (c.max - c.min) + ' 分钟'
    }
  }
  return {
    choices: ranked,
    center,
    budget,
    weather,
    live,
    calculated: Date.now(),
    notice: warning,
    analyzed: available.length,
  }
}

const cache = new Map<string, { key: string; expires: number; promise: Promise<Plan> }>()
export function forgetPlan(roomId: string) {
  cache.delete(roomId)
}
export function currentPlan(room: Room, refresh = false) {
  const key = getPlanKey(room),
    hit = cache.get(room.id)
  if (hit && key === hit.key && hit.expires > Date.now() && (!refresh || hit.expires > Date.now() + 110000))
    return hit.promise
  const promise = recommend(room, getWeather(room))
  cache.set(room.id, { key, promise, expires: Date.now() + 120000 })
  promise.catch(() => {
    if (cache.get(room.id)?.promise === promise) cache.delete(room.id)
  })
  if (cache.size > 200) cache.delete(cache.keys().next().value!)
  return promise
}
