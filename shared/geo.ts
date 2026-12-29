import type { Point } from './domain'

const rad = Math.PI / 180
export const distance = (a: Point, b: Point) => {
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lng - b.lng) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.min(Math.sqrt(h), 1))
}
export const meanPoint = (points: Point[]) => {
  const sums = points.reduce((p, q) => ({ lng: p.lng + q.lng, lat: p.lat + q.lat }), { lng: 0, lat: 0 })
  return { lng: sums.lng / points.length, lat: sums.lat / points.length }
}
// A compromise between the geometric median and a minimax location.
// Search from the centroid, reducing step size until the change is < 10 m.
export function meetingCenter(
  points: Point[],
  cost: (km: number, index: number) => number = (km) => km,
): Point {
  if (!points.length) throw new Error('缺少出发地点')
  let best = meanPoint(points)
  const loss = (p: Point) => {
    const values = points.map((q, i) => cost(distance(p, q), i))
    return (0.5 * values.reduce((a, b) => a + b, 0)) / points.length + 0.5 * Math.max(...values)
  }
  let step = Math.max(...points.map((p) => distance(p, best))) / 2,
    score = loss(best)
  const dx = 111.32 * Math.cos(best.lat * rad)
  for (let i = 0; i < 64 && step > 0.009; i++) {
    let improved = false
    const start = best
    for (let dir = 0; dir < 16; dir++) {
      const a = (Math.PI / 8) * dir,
        next = {
          lng: start.lng + (Math.cos(a) * step) / dx,
          lat: start.lat + (Math.sin(a) * step) / 111.32,
        }
      const value = loss(next)
      if (value < score) {
        best = next
        score = value
        improved = true
      }
    }
    if (!improved) step /= 2
  }
  return best
}
// WGS84 ⇄ GCJ-02 for the AMap service boundary only.
export function forAmap(p: Point): Point {
  if (p.lng < 72 || p.lng > 138 || p.lat < 0.8 || p.lat > 56) return { ...p }
  const x = p.lng - 105,
    y = p.lat - 35,
    pi = Math.PI
  const wave = (v: number) => Math.sin(v * pi)
  const f = ((20 * wave(6 * x) + 20 * wave(2 * x)) * 2) / 3
  let lat = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x)) + f
  lat += ((20 * wave(y) + 40 * wave(y / 3) + 160 * wave(y / 12) + 320 * wave(y / 30)) * 2) / 3
  let lng = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x)) + f
  lng += ((20 * wave(x) + 40 * wave(x / 3) + 150 * wave(x / 12) + 300 * wave(x / 30)) * 2) / 3
  const a = 6378245,
    ee = 0.006693421622965943
  const angle = p.lat * rad,
    magic = 1 - ee * Math.sin(angle) ** 2,
    root = Math.sqrt(magic)
  return {
    lat: p.lat + (lat * magic * root) / (a * (1 - ee) * rad),
    lng: p.lng + (lng * root) / (a * Math.cos(angle) * rad),
  }
}
export function fromAmap(p: Point) {
  const result = { ...p }
  for (let i = 0; i < 3; i++) {
    const shifted = forAmap(result)
    result.lng += p.lng - shifted.lng
    result.lat += p.lat - shifted.lat
  }
  return result
}
export function amapCoord(p: Point) {
  const gcj = forAmap(p)
  return gcj.lng.toFixed(6) + ',' + gcj.lat.toFixed(6)
}
export function navigation(r: Point & { name: string }, mode: string, start?: Point & { name: string }) {
  const params = new URLSearchParams({
    to: amapCoord(r) + ',' + r.name.replaceAll(',', '，'),
    mode: mode === 'drive' ? 'car' : mode === 'transit' ? 'bus' : mode === 'bike' ? 'ride' : 'walk',
    coordinate: 'gaode',
    callnative: '1',
    src: 'fandadao',
  })
  if (start) params.set('from', amapCoord(start) + ',' + start.name.replaceAll(',', '，'))
  return 'https://uri.amap.com/navigation?' + params.toString()
}
