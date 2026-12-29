/** Geographic coordinates kept as WGS84 in our database. */
export type Point = { lng: number; lat: number }
export type Place = Point & { name: string }
export type Mode = 'drive' | 'transit' | 'walk' | 'bike'
export const modeNames: Record<Mode, string> = {
  drive: '驾车',
  transit: '公共交通',
  walk: '步行',
  bike: '骑行',
}
export const categories = [
  '火锅',
  '粤菜',
  '烤肉',
  '江浙菜',
  '川菜',
  '湘菜',
  '小吃快餐',
  '京菜',
  '西餐',
  '日料',
  '素食',
  '海鲜',
  '家常菜',
  '其他',
] as const
export type Category = (typeof categories)[number]
// Keep the first nine persisted photo IDs stable when introducing the HELIU pixel characters.
export const avatarOrder = [9, 11, 10, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7, 8] as const
export type User = { id: string; name: string; avatar: number }
export type Member = User & {
  start: Place
  mode: Mode
  sample?: boolean
  companion?: boolean
  limit: number
  tastes: Category[]
}
export type Preferences = {
  title: string
  city: string
  date: string
  time: string
  low: number
  high: number
  cuisines: Category[]
  avoid: boolean
}
export type Restaurant = Point & {
  id: string
  name: string
  city: string
  area: string
  address: string
  price?: number
  rating?: number
  category: Category
  photo: number
  dishes?: string[]
  source: 'demo' | 'osm' | 'amap' | 'custom'
  openHours?: string
  externalId?: string
}
export type Message = { id: string; from: string; text: string; time: number; system?: boolean }
export type Review = {
  user: User
  rating: number
  price?: number
  text: string
  time: number
  restaurantId: string
}
export type Room = Preferences & {
  id: string
  host: string
  created: number
  invite: string
  demo: boolean
  members: Member[]
  votes: Record<string, string[]>
  messages: Message[]
  extra: Restaurant[]
  reviews: Review[]
  final?: Restaurant
  revision: number
}
export type RoomInfo = Pick<Room, 'id' | 'title' | 'date' | 'time' | 'city' | 'demo' | 'host'> & {
  count: number
  final?: string
  avatars: number[]
}
export type Invitation = RoomInfo & { hostName: string; high: number; low: number }
export type LoginState = { kind: 'guest' | 'lan' | 'local' | 'heliu' | 'device'; login?: string }
export type State = {
  desktop?: { available: boolean; sharing: boolean }
  identity?: LoginState
  me: User
  rooms: RoomInfo[]
  current: Room
  favorites: Restaurant[]
  inviteBase: string
  amap: boolean
}
export type Weather = {
  temp: number
  description: string
  rain: boolean
  code: number
  source: '高德天气' | 'Open-Meteo'
  time: string
  forecast: boolean
}
export type Trip = {
  userId: string
  minutes: number
  km: number
  delay: number
  mode: Mode
  source: 'amap' | 'network' | 'estimate'
  path?: number[]
  segments?: { path: number[]; status: string }[]
}
export type Choice = {
  restaurant: Restaurant
  trips: Trip[]
  avg: number
  min: number
  max: number
  score: number
  reason: string
  delay: number
  weatherFit: boolean
}
export type Plan = {
  choices: Choice[]
  center: Point
  budget: number
  weather: Weather | null
  calculated: number
  live: boolean
  notice?: string
  analyzed: number
}
export type MapData = {
  roadNames?: [number, string, number, number[]][]
  roads: [number, string, number, number[]][]
  green: number[][]
  water: number[][]
  campus: number[][]
  streams: [string, number, number[]][]
  rail: number[][]
  metro: [string, number, number][]
}
export function toLocal(x: number, y: number): Point {
  return { lng: 121 + x / 100000, lat: 31 + y / 100000 }
}
export function dateInChina(offset = 0, now = Date.now()) {
  return new Date(now + offset * 86400000 + 28800000).toISOString().slice(0, 10)
}
// New invitations and the example room both start with a dinner people can still reach.
export function nextDinner(now = Date.now()) {
  const local = new Date(now + 28800000)
  const mins = local.getUTCHours() * 60 + local.getUTCMinutes()
  const tomorrow = mins > 21 * 60
  const start = tomorrow ? 19 * 60 : Math.max(19 * 60, Math.ceil((mins + 45) / 30) * 30)
  return {
    date: dateInChina(tomorrow ? 1 : 0, now),
    time: Math.floor(start / 60) + ':' + String(start % 60).padStart(2, '0'),
  }
}
export function defaultMealTitle(prefs: Pick<Preferences, 'time' | 'date'>) {
  if (prefs.time < '10:30') return '一起吃早饭'
  if (prefs.time < '15:00') return '一起吃午饭'
  return prefs.date === dateInChina() ? '今晚吃什么？' : '晚饭吃什么？'
}
export function dateLabel(date: string) {
  if (date === dateInChina()) return '今天'
  if (date === dateInChina(1)) return '明天'
  if (date === dateInChina(2)) return '后天'
  const [, m, d] = date.split('-')
  return Number(m) + '月' + Number(d) + '日'
}
export function money(low: number, high: number) {
  if (!low && !high) return '预算不限'
  if (!high) return '¥' + low + ' 以上'
  if (!low) return '¥' + high + ' 以内'
  if (low === high) return '¥' + low
  return '¥' + low + '–' + high
}
export function budgetOf(room: Pick<Room, 'high' | 'members'>) {
  return [room.high, ...room.members.map((m) => m.limit)].reduce(
    (total, next) => (!total ? next : !next ? total : Math.min(total, next)),
    0,
  )
}
// A friend's hard ceiling takes precedence over the group's desired minimum.
export function effectiveLow(low: number, budget: number) {
  return budget && budget < low ? 0 : low
}
// Keep group feedback separate from the source record. It must never travel
// to another room through a saved restaurant, or be mistaken for a public rating.
export function feedback(reviews: Review[], r: Restaurant) {
  const entries = reviews.filter((v) => v.restaurantId === r.id)
  const costs = entries.flatMap((v) => (v.price ? [v.price] : []))
  const localPrice = costs.length
    ? Math.round(costs.reduce((sum, n) => sum + n, 0) / costs.length)
    : undefined
  const localRating = entries.length
    ? entries.reduce((sum, v) => sum + v.rating, 0) / entries.length
    : undefined
  return { entries, localPrice, localRating, price: r.price || localPrice, rating: localRating ?? r.rating }
}
export function tripLabel(minutes: number) {
  return minutes < 60
    ? minutes + ' 分钟'
    : Math.floor(minutes / 60) + ' 小时' + (minutes % 60 ? ' ' + (minutes % 60) + ' 分钟' : '')
}
export const shortName = (name: string) => name.split(/[（(]/)[0].trim()
export function photoFor(cat: Category) {
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 15, 16, 13, 13][categories.indexOf(cat)]
}
export function getPlanKey(room: Room) {
  return JSON.stringify([
    room.id,
    room.date,
    room.time,
    room.low,
    room.high,
    room.cuisines,
    room.avoid,
    room.city,
    room.extra.map((x) => x.id),
    room.final?.id,
    room.members.map(({ id, start, mode, limit, tastes }) => [id, start, mode, limit, tastes]),
    room.reviews,
  ])
}
