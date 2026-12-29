import { isRush, roadPressure, slowRatio } from '../../shared/traffic'
import { cityByName } from '../../shared/cities'
import { type Member, type MapData, type Point, type Choice, toLocal } from '../../shared/domain'

export interface Size {
  w: number
  h: number
}
export type XY = { x: number; y: number }
export type View = Size & Point & { scale: number }
export const longitude = (lat: number) => 111.32 * Math.cos((Math.PI * lat) / 180)
export function project(p: Point, v: View): XY {
  return {
    x: v.w / 2 + (p.lng - v.lng) * longitude(v.lat) * v.scale,
    y: v.h / 2 + (v.lat - p.lat) * 111.2 * v.scale,
  }
}
export function inverted(p: XY, v: View): Point {
  return {
    lng: v.lng + (p.x - v.w / 2) / v.scale / longitude(v.lat),
    lat: v.lat - (p.y - v.h / 2) / v.scale / 111.2,
  }
}
export function frame(size: Size, members: Member[], choices: Choice[]): View {
  const points: Point[] = [...members.map((m) => m.start), ...choices.map((c) => c.restaurant)]
  const left = Math.min(...points.map((p) => p.lng)),
    right = Math.max(...points.map((p) => p.lng))
  const top = Math.max(...points.map((p) => p.lat)),
    bottom = Math.min(...points.map((p) => p.lat))
  const lat = (top + bottom) / 2
  const small = size.w < 520 || size.h < 440
  const dx = Math.max(small ? 2.2 : 3.0, (right - left) * longitude(lat))
  const dy = Math.max(small ? 1.9 : 2.6, (top - bottom) * 111.2)
  const padT = small ? 91 : Math.min(132, size.h * 0.23)
  const padB = small ? 108 : Math.max(157, Math.min(182, size.h * 0.271))
  const scale = Math.max(
    1,
    Math.min(
      (size.w - (small ? 108 : Math.max(168, size.w * 0.33))) / dx,
      (size.h - padT - padB) / dy,
      small ? 126 : 182,
    ),
  )
  return { ...size, lng: (left + right) / 2, lat: lat + (padT - padB) / (2 * 111.2 * scale), scale }
}
export async function readCompressed<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) throw new Error('地图暂时无法加载')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] !== 31) return JSON.parse(new TextDecoder().decode(bytes))
  if (typeof DecompressionStream === 'function') {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).json() as Promise<T>
  }
  const { gunzipSync } = await import('fflate')
  return JSON.parse(new TextDecoder().decode(gunzipSync(bytes)))
}
const mapLoads = new Map<string, Promise<MapData>>()
export function loadMap(city: string) {
  const file = city === '上海' ? 'shanghai' : cityByName(city).adcode
  if (!mapLoads.has(file)) {
    const data = readCompressed<MapData>('./maps/' + file + '.json.gz')
    data.catch(() => mapLoads.delete(file))
    mapLoads.set(file, data)
    if (mapLoads.size > 3) mapLoads.delete(mapLoads.keys().next().value!)
  }
  return mapLoads.get(file)!
}

const namesShanghai: [string, number, number, number][] = [
  ['静安区', 121.4375, 31.2297, 1],
  ['黄浦区', 121.48, 31.2252, 1],
  ['徐汇区', 121.4299, 31.1934, 1],
  ['虹口区', 121.486, 31.261, 1],
  ['浦东新区', 121.514, 31.2198, 1],
  ['普陀区', 121.4098, 31.2484, 1],
  ['长宁区', 121.412, 31.21, 1],
  ['外滩', 121.48415, 31.2395, 2],
  ['陆家嘴', 121.5017, 31.241, 2],
  ['静安寺', 121.44075, 31.22376, 2],
  ['新天地', 121.46982, 31.2179, 2],
  ['人民广场', 121.4704, 31.2323, 2],
  ['上海火车站', 121.4511, 31.25156, 2],
  ['田子坊', 121.4617, 31.2096, 2],
  ['南京西路', 121.4562, 31.2314, 2],
  ['中山公园', 121.4127, 31.2238, 3],
  ['复兴公园', 121.4638, 31.2208, 3],
  ['豫园', 121.4877, 31.2298, 3],
  ['鲁迅公园', 121.4806, 31.2731, 3],
  ['世纪公园', 121.5446, 31.21595, 3],
  ['人民公园', 121.4651, 31.2343, 3],
  ['静安雕塑公园', 121.4578, 31.2378, 3],
  ['上海植物园', 121.4376, 31.1478, 3],
  ['虹口足球场', 121.4743, 31.271, 2],
  ['长寿路', 121.4318, 31.2406, 2],
  ['徐家汇', 121.4323, 31.1975, 2],
  ['静安公园', 121.4423, 31.2226, 3],
  ['北外滩', 121.4974, 31.2504, 2],
  ['武康大楼', 121.4359, 31.20586, 2],
  ['衡山路', 121.4419, 31.20645, 2],
  ['上海博物馆', 121.4703, 31.2304, 2],
  ['上海中心大厦', 121.50083, 31.23505, 2],
  ['世博园', 121.487, 31.1863, 3],
  ['上海图书馆', 121.4397, 31.21, 2],
  ['滨江公园', 121.476, 31.1912, 3],
  ['世博会博物馆', 121.4771, 31.1992, 2],
  ['老西门', 121.4784, 31.2211, 2],
  ['四川北路', 121.4795, 31.2537, 2],
  ['华山公园', 121.427, 31.208, 3],
  ['交通大学', 121.43, 31.204, 2],
  ['世纪大道', 121.5225, 31.2307, 2],
  ['打浦桥', 121.464, 31.2082, 2],
]
type Box = { x: number; y: number; w: number; h: number }
const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const textFont = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
const clamp = (n: number, a: number, b: number) => Math.min(Math.max(n, a), b)
export function paint(
  canvas: HTMLCanvasElement,
  city: string,
  data: MapData,
  v: View,
  traffic: boolean,
  blocked: Box[],
  live: boolean,
  time = '19:00',
  rain = false,
) {
  const ctx = canvas.getContext('2d', { alpha: false })!
  const { w, h, scale } = v
  const ratio = Math.min(2.4, Math.max(1.5, window.devicePixelRatio))
  const pixelW = Math.round(w * ratio),
    pixelH = Math.round(h * ratio)
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW
    canvas.height = pixelH
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.fillStyle = '#192230'
  ctx.fillRect(0, 0, w, h)
  const sx = (longitude(v.lat) * scale) / 1e5,
    sy = (-111.2 * scale) / 1e5
  const cx = (v.lng - 121) * 1e5,
    cy = (v.lat - 31) * 1e5
  const x = (i: number) => (i - cx) * sx + w / 2,
    y = (j: number) => (j - cy) * sy + h / 2
  const paths = (lines: number[][], fill?: string, stroke?: string, width = 1) => {
    ctx.beginPath()
    for (const p of lines) {
      ctx.moveTo(x(p[0]), y(p[1]))
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(x(p[i]), y(p[i + 1]))
      if (fill) ctx.closePath()
    }
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.lineWidth = width
      ctx.strokeStyle = stroke
      ctx.stroke()
    }
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const sl = clamp((scale / 76) ** 0.62, 0.45, 2.7)
  const passes = (p: number[]) => {
    for (let i = 0; i < p.length; i += 2)
      if (Math.abs(p[i] - cx) * sx < w / 2 + 90 && Math.abs(p[i + 1] - cy) * -sy < h / 2 + 90) return true
    return false
  }
  paths(data.campus.filter(passes), '#242a3b')
  paths(data.green.filter(passes), '#1c413e', '#234a46', 0.6)
  paths(
    data.streams.filter((p) => !p[1] && passes(p[2])).map((s) => s[2]),
    undefined,
    '#224563',
    1.7 * sl,
  )
  paths(
    data.streams.filter((p) => p[1] && passes(p[2])).map((s) => s[2]),
    undefined,
    '#244f76',
    4.6 * sl,
  )
  paths(
    data.water.filter((p) => p.length >= 150 || passes(p)),
    '#214972',
    '#34628e',
    0.65,
  )
  const rail = data.rail.filter(passes)
  paths(rail, undefined, '#354055', 1.6 * sl)
  ctx.setLineDash([4 * sl, 4 * sl])
  paths(rail, undefined, '#192637', 0.85 * sl)
  ctx.setLineDash([])
  const roads: number[][][] = Array.from({ length: 10 }, () => [])
  for (const [level, , , p] of data.roads) {
    if ((level > 6 && scale < 50) || (level > 4 && scale < 27) || !passes(p)) continue
    roads[level].push(p)
  }
  const widths = [6.4, 5.6, 4.5, 3.6, 2.7, 2.05, 1.95, 1.6, 1.15, 0.95]
  // Keep the minor road network muted behind avatars and route lines at city scale.
  const colors = [
    '#586981',
    '#4a5b73',
    '#42536a',
    '#3a4a60',
    '#303f53',
    '#2b394e',
    '#2c394c',
    '#283649',
    '#263446',
    '#283648',
  ]
  for (let i = 9; i >= 0; i--) {
    if (i <= 3)
      paths(roads[i], undefined, i <= 1 ? '#1c2635' : i === 2 ? '#172333' : '#182231', widths[i] * sl + 1.7)
    paths(roads[i], undefined, colors[i], widths[i] * sl)
  }
  if (traffic && !live) {
    const rush = isRush(time)
    const levels = ['#4ec695', '#f2b154', '#ef847c']
    for (let i = 0; i <= 2; i++) {
      const groups: number[][][] = [[], [], []]
      for (const line of roads[i]) {
        const slow = slowRatio(roadPressure(city, i, line), rush, rain)
        groups[slow < 0.34 ? 0 : slow < 0.47 ? 1 : 2].push(line)
      }
      groups.forEach((g, j) => paths(g, undefined, levels[j], (i === 0 ? 3.5 : 2.25) * sl))
    }
  }
  const occupied: Box[] = [...blocked]
  const drawText = (
    name: string,
    px: number,
    py: number,
    fontSize: number,
    weight: number,
    color: string,
    angle = 0,
    margin = 8,
    stroke = '#15202e',
  ) => {
    if (px < -22 || py < -6 || px > w + 22 || py > h + 6 || !name) return false
    ctx.font = weight + ' ' + fontSize + 'px ' + textFont
    const width = ctx.measureText(name).width
    const bw = width * Math.abs(Math.cos(angle)) + fontSize * Math.abs(Math.sin(angle)),
      bh = width * Math.abs(Math.sin(angle)) + fontSize * Math.abs(Math.cos(angle))
    const box = {
      x: px - bw / 2 - margin,
      y: py - bh / 2 - margin * 0.7,
      w: bw + margin * 2,
      h: bh + margin * 1.4,
    }
    if (occupied.some((b) => intersects(b, box))) return false
    occupied.push(box)
    ctx.save()
    ctx.translate(px, py)
    if (angle) ctx.rotate(angle)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.strokeStyle = stroke
    ctx.lineWidth = fontSize >= 15 ? 3 : 2.8
    ctx.strokeText(name, 0, 0)
    ctx.fillStyle = color
    ctx.fillText(name, 0, 0)
    ctx.restore()
    return true
  }
  const hotspots =
    city === '上海'
      ? namesShanghai
      : cityByName(city).places.map(
          (p, i) => [p.name, p.lng, p.lat, i ? 2 : 1] as [string, number, number, number],
        )
  for (const [name, lng, lat, level] of hotspots) {
    if (level > 1 && scale < 28) continue
    const pt = project({ lat, lng }, v)
    drawText(
      name,
      pt.x,
      pt.y,
      level === 1 ? clamp(18 * sl, 14, 22) : level === 3 ? 12 : 13,
      level === 1 ? 600 : 500,
      level === 1 ? '#a5b2c5' : level === 3 ? '#74bea1' : '#96a7be',
      0,
      level === 1 ? 9 : 7,
    )
  }
  if (city === '上海') {
    const pt = project({ lng: 121.4915, lat: 31.2355 }, v)
    drawText('黄 浦 江', pt.x, pt.y, 13, 500, '#82b3e3', 1.23, 6, '#1f4368')
  }
  const labelRows = (data.roadNames ?? data.roads).filter(
    ([level, name, , p]) => name && level <= (scale > 95 ? 5 : 4) && name.length <= 9 && passes(p),
  )
  const done = new Map<string, XY>()
  const labels: { length: number; name: string; level: number; px: number; py: number; a: number }[] = []
  for (const [level, name, , p] of labelRows) {
    const last = p.length - 2
    const dx = x(p[last]) - x(p[0]),
      dy = y(p[last + 1]) - y(p[1])
    const length = Math.hypot(dx, dy)
    if (length < Math.min(74, name.length * 10)) continue
    let a = Math.atan2(dy, dx)
    if (a > Math.PI / 2) a -= Math.PI
    if (a < -Math.PI / 2) a += Math.PI
    const i = Math.floor(last / 4) * 2
    const px = p.length > 4 ? x(p[i]) : x(p[0]) + dx / 2,
      py = p.length > 4 ? y(p[i + 1]) : y(p[1]) + dy / 2
    labels.push({ name, level, px, py, a, length })
  }
  labels.sort((a, b) => a.level - b.level || b.length - a.length)
  for (const { name, level, px, py, a } of labels) {
    const other = done.get(name)
    if (other && Math.hypot(px - other.x, py - other.y) < 360) continue
    if (
      drawText(
        name,
        px,
        py,
        level < 2 ? 11.5 : 11,
        400,
        level <= 1 ? '#a6b6c9' : '#8494ab',
        a,
        level <= 2 ? 13 : 17,
        level <= 1 ? '#293750' : '#1b2738',
      )
    )
      done.set(name, { x: px, y: py })
  }
  for (const [name, a, b] of data.metro) {
    if (name.length > 9 || scale < 41) continue
    const pt = project(toLocal(a, b), v)
    const margin = scale < 100 ? 15 : 8
    if (drawText(name, pt.x + 3, pt.y, 11.5, 500, '#91a9c9', 0, margin)) {
      ctx.fillStyle = '#1b2738'
      ctx.beginPath()
      ctx.arc(pt.x - name.length * 5.7 - 6, pt.y, 3.3, 0, 2 * Math.PI)
      ctx.fill()
      ctx.lineWidth = 1.7
      ctx.strokeStyle = '#6e89a8'
      ctx.stroke()
    }
  }
}
