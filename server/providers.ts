import { z } from 'zod'
import { cityByName } from '../shared/cities'
import {
  dateInChina,
  type Member,
  type Point,
  type Preferences,
  type Place,
  type Restaurant,
  type Trip,
  type Weather,
} from '../shared/domain'
import { amapCoord, fromAmap } from '../shared/geo'
import { categoryOf, nearestPlace, imageFor } from './locations'

export const hasAmap = () => Boolean(process.env.AMAP_WEB_KEY?.trim())
const citycodes: Record<string, string> = {
  上海: '021',
  北京: '010',
  广州: '020',
  深圳: '0755',
  杭州: '0571',
  成都: '028',
  重庆: '023',
  武汉: '027',
  南京: '025',
  西安: '029',
  长沙: '0731',
  苏州: '0512',
}
export async function amap(path: string, params: Record<string, string>, timeout = 3900) {
  const key = process.env.AMAP_WEB_KEY?.trim()
  if (!key) throw new Error('地图服务未配置')
  const url = new URL('https://restapi.amap.com/' + path)
  url.search = new URLSearchParams({ ...params, key }).toString()
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(timeout) })
  if (!response.ok) throw new Error('地图服务暂不可用')
  const data = (await response.json()) as Record<string, unknown>
  if (data.status !== '1') throw new Error('地图服务不可用')
  return data
}
const field = z.preprocess(
  (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : ''),
  z.string(),
)
const business = z.object({ business_area: field, cost: field, rating: field, opentime_today: field })
const poi = z.object({
  id: field,
  name: field,
  location: field,
  address: field,
  type: field,
  adname: field,
  cityname: field,
  business: business.nullish().catch(undefined),
})
function readLocation(s: string) {
  const [lng, lat] = s.split(',').map(Number)
  if (!lng || !lat || !isFinite(lng + lat)) return null
  return fromAmap({ lng, lat })
}
export async function searchAmap(city: string, query: string): Promise<Place[]> {
  const { pois } = await amap('v5/place/text', {
    keywords: query,
    region: cityByName(city).adcode,
    city_limit: 'true',
    page_size: '12',
  })
  return z
    .array(poi)
    .parse(pois)
    .flatMap((p) => {
      const location = readLocation(p.location)
      if (!p.name || !location) return []
      return [{ name: p.name.slice(0, 50), ...location }]
    })
}
export async function restaurantsAmap(city: string, center: Point, keywords = '', radius = 3500) {
  const { pois } = await amap('v5/place/around', {
    location: amapCoord(center),
    types: '050000',
    ...(keywords ? { keywords } : {}),
    radius: String(Math.min(50000, radius)),
    sortrule: 'weight',
    show_fields: 'business',
    page_size: '25',
  })
  return z
    .array(poi)
    .parse(pois)
    .flatMap((p): Restaurant[] => {
      const loc = readLocation(p.location)
      if (!loc || !p.name || !p.id || (p.cityname && !p.cityname.startsWith(city))) return []
      const category = categoryOf((p.name + p.type).toLowerCase())
      const price = Number(p.business?.cost),
        rating = Number(p.business?.rating)
      return [
        {
          id: 'amap-' + p.id,
          externalId: p.id,
          source: 'amap',
          city,
          ...loc,
          name: p.name.slice(0, 80),
          area: (p.business?.business_area || p.adname || nearestPlace(city, loc).name).slice(0, 40),
          address: p.address.slice(0, 120),
          category,
          photo: imageFor(p.name, category),
          price: price > 0 && price <= 10000 ? Math.round(price) : undefined,
          rating: rating > 0 && rating <= 5 ? rating : undefined,
          openHours: p.business?.opentime_today?.slice(0, 120),
        },
      ]
    })
}
const cost = z.object({ duration: field }).optional()
const tmcs = z.object({ tmc_status: field, tmc_distance: field, tmc_polyline: field })
const step = z.object({ polyline: field, tmcs: z.array(tmcs).catch([]) })
const transitSegment = z.object({
  walking: z
    .object({ steps: z.array(step).catch([]) })
    .nullish()
    .catch(undefined),
  bus: z
    .object({ buslines: z.array(z.object({ polyline: field })).catch([]) })
    .nullish()
    .catch(undefined),
})
const pathSchema = z.object({
  distance: field,
  duration: field,
  cost,
  steps: z.array(step).catch([]),
  segments: z.array(transitSegment).catch([]),
})
const routeSchema = z.object({
  paths: z.array(pathSchema).optional(),
  transits: z.array(pathSchema).optional(),
})
function toTrack(str: string) {
  return str.split(';').flatMap((str) => {
    const pt = readLocation(str)
    return pt ? [Number(pt.lng.toFixed(6)), Number(pt.lat.toFixed(6))] : []
  })
}
export async function routeAmap(member: Member, dest: Restaurant, avoid: boolean): Promise<Trip> {
  const { mode, start } = member
  const kind = { drive: 'driving', transit: 'transit/integrated', walk: 'walking', bike: 'bicycling' }[mode]
  const params: Record<string, string> = {
    origin: amapCoord(start),
    destination: amapCoord(dest),
    show_fields: 'cost,polyline',
  }
  if (mode === 'drive') {
    params.strategy = avoid ? '33' : '32'
    params.show_fields += ',tmcs'
  }
  if (mode === 'transit') params.city1 = params.city2 = citycodes[dest.city]
  const data = await amap('v5/direction/' + kind, params, 2900)
  const route = routeSchema.parse(data.route ?? data.data)
  const path = (route.paths ?? route.transits)?.[0]
  const duration = Number(path?.cost?.duration || path?.duration)
  if (!path || !(duration > 0 && Number(path.distance) >= 0)) throw Error('没有可用路线')
  const segments = path.steps
    .flatMap((s) => s.tmcs)
    .map((t) => ({
      path: toTrack(t.tmc_polyline),
      status: t.tmc_status,
      meters: Number(t.tmc_distance) || 0,
    }))
  const congestion = segments.reduce(
    (n, t) => n + (/拥堵/.test(t.status) ? 1 : t.status === '缓行' ? 0.4 : 0) * t.meters,
    0,
  )
  const delay = Math.round((Math.min(0.7, congestion / Math.max(1, Number(path.distance))) * duration) / 60)
  const track =
    mode === 'transit'
      ? path.segments.flatMap((s) => [
          ...(s.walking?.steps.flatMap((w) => toTrack(w.polyline)) ?? []),
          ...toTrack(s.bus?.buslines[0]?.polyline ?? ''),
        ])
      : path.steps.flatMap((s) => toTrack(s.polyline))
  return {
    userId: member.id,
    mode,
    source: 'amap',
    minutes: Math.max(1, Math.round(duration / 60)),
    km: Math.round(Number(path.distance) / 100) / 10,
    delay,
    path: track,
    segments: segments.filter((s) => s.path.length > 3),
  }
}

export function decodeWeather(code: number) {
  return code === 0
    ? '晴'
    : code === 1
      ? '晴间多云'
      : code === 2
        ? '多云'
        : code === 3
          ? '阴'
          : code < 49
            ? '雾'
            : code < 58
              ? '小雨'
              : code < 68
                ? code <= 61
                  ? '小雨'
                  : code <= 63
                    ? '中雨'
                    : '大雨'
                : code < 80
                  ? '雪'
                  : code < 83
                    ? '阵雨'
                    : code < 90
                      ? '阵雪'
                      : '雷雨'
}
type Forecast = { now: Weather; hours: Map<string, Weather> }
const weatherCache = new Map<string, { time: number; data: Promise<Forecast | null> }>()
async function queryWeather(city: string): Promise<Forecast | null> {
  const c = cityByName(city)
  try {
    const params = new URLSearchParams({
      latitude: c.center.lat.toFixed(2),
      longitude: c.center.lng.toFixed(2),
      current: 'temperature_2m,weather_code',
      hourly: 'temperature_2m,weather_code',
      timezone: 'Asia/Shanghai',
      forecast_days: '8',
    })
    const res = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {
      redirect: 'error',
      signal: AbortSignal.timeout(3600),
    })
    if (!res.ok) throw Error()
    const json = z
      .object({
        current: z.object({ time: z.string(), temperature_2m: z.number(), weather_code: z.number() }),
        hourly: z
          .object({
            time: z.array(z.string()),
            temperature_2m: z.array(z.number().nullable()),
            weather_code: z.array(z.number().nullable()),
          })
          .optional(),
      })
      .parse(await res.json())
    const make = (time: string, temp: number, code: number, forecast: boolean): Weather => ({
      time,
      code,
      temp: Math.round(temp),
      description: decodeWeather(code),
      rain: code >= 50,
      forecast,
      source: 'Open-Meteo',
    })
    const hours = new Map<string, Weather>()
    json.hourly?.time.forEach((t, i) => {
      const temp = json.hourly!.temperature_2m[i],
        code = json.hourly!.weather_code[i]
      if (temp != null && code != null) hours.set(t, make(t, temp, code, true))
    })
    return {
      now: make(json.current.time, json.current.temperature_2m, json.current.weather_code, false),
      hours,
    }
  } catch {
    if (hasAmap())
      try {
        const { lives } = await amap('v3/weather/weatherInfo', { city: c.adcode, extensions: 'base' }, 2000)
        const info = z
          .array(z.object({ temperature: field, weather: field, reporttime: field }))
          .parse(lives)[0]
        if (!info?.temperature || !info.weather) return null
        const rain = /雨|雪/.test(info.weather)
        return {
          now: {
            time: info.reporttime.replace(' ', 'T'),
            code: rain ? 61 : info.weather.includes('晴') ? 0 : 2,
            temp: Number(info.temperature),
            description: info.weather,
            rain,
            forecast: false,
            source: '高德天气',
          },
          hours: new Map(),
        }
      } catch {
        /* Offline rankings can still be computed. */
      }
    return null
  }
}
export async function getWeather(p: Pick<Preferences, 'city' | 'date' | 'time'>) {
  if (process.env.NO_WEATHER === '1') return null
  let item = weatherCache.get(p.city)
  if (!item || Date.now() - item.time > 15 * 60 * 1000) {
    item = { time: Date.now(), data: queryWeather(p.city) }
    weatherCache.set(p.city, item)
  }
  const report = await item.data
  if (!report) {
    weatherCache.delete(p.city)
    return null
  }
  const key = p.date + 'T' + p.time.slice(0, 2) + ':00'
  const current = p.date === dateInChina()
  const future = Date.parse(key + ':00+08:00') - Date.now() > 45 * 60 * 1000
  return future ? (report.hours.get(key) ?? (current ? report.now : null)) : current ? report.now : null
}
