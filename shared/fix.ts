import { cityByName, cities } from './cities'
import { distance } from './geo'
import type { Place } from './domain'
export type PositionSample = { longitude: number; latitude: number; accuracy: number; time: number }
export function interpretFix(
  city: string,
  p: PositionSample,
  now = Date.now(),
): { place: Place; notice: string } {
  if (
    ![p.longitude, p.latitude, p.accuracy, p.time].every(Number.isFinite) ||
    p.accuracy < 0 ||
    Math.abs(p.latitude) > 90 ||
    Math.abs(p.longitude) > 180
  )
    throw Error('位置数据无效，请手动选点或重试。')
  // Browser timestamps normally use milliseconds. The WebKit automation
  // location provider also emits Unix microseconds. Normalize only that scale
  // before checking the same expiry and future skew limits.
  const timestamp = p.time >= 1e14 ? p.time / 1000 : p.time
  if (timestamp < now - 120000 || timestamp > now + 60000)
    throw Error('设备返回了旧位置，请重新定位或选择附近地标。')
  if (p.accuracy > 1500)
    throw Error('设备定位误差约 ' + (p.accuracy / 1000).toFixed(1) + ' 公里，请在地图上确认出发点。')
  const at = { lng: Number(p.longitude.toFixed(3)), lat: Number(p.latitude.toFixed(3)) }
  const info = cityByName(city)
  const nearest = cities.reduce((a, b) => (distance(a.center, at) < distance(b.center, at) ? a : b))
  const away = distance(info.center, at)
  if (away > 110 || (away > 30 && nearest.name !== city && distance(nearest.center, at) < 16)) {
    throw Error(
      '当前位置不在' +
        city +
        '附近，' +
        (distance(nearest.center, at) < 25 ? '更接近' + nearest.name + '。' : '') +
        '请检查饭局城市或手动选择地标。',
    )
  }
  const near = info.places.reduce((a, b) => (distance(a, at) < distance(b, at) ? a : b))
  const name = distance(near, at) < 2 ? near.name + '附近' : '我的位置附近'
  const error = p.accuracy > 0 ? '设备报告误差约 ' + Math.ceil(p.accuracy) + ' 米。' : '设备未报告精度。'
  const tip =
    away > 12
      ? '可能超出城区路网，行程按距离估算。'
      : p.accuracy > 200
        ? '范围较大，建议改选附近地标。'
        : '保存前请核对。'
  return { place: { ...at, name }, notice: error + tip }
}
