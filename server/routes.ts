import { type Member, type Point, type Trip, type Mode, type Restaurant, type Room } from '../shared/domain'
import { distance, meetingCenter } from '../shared/geo'
import { isRush, roadPressure, slowRatio } from '../shared/traffic'
import { loadCityMap } from './locations'
import { cityByName } from '../shared/cities'

const roundKm = (km: number) => Math.round(km * 10) / 10
const detour = { drive: 1.37, walk: 1.22, bike: 1.25, transit: 1.35 }
const speedKph = { drive: 24, walk: 4.6, bike: 13, transit: 25 }
const overhead = { drive: 5, walk: 0, bike: 2, transit: 10 }
// Center the POI search on balanced *time*, before evaluating actual roads.
// With identical modes the optimizer recovers the geographic midpoint.
export function meetingFor(room: Pick<Room, 'members' | 'time' | 'avoid'>) {
  const rush = isRush(room.time)
  return meetingCenter(
    room.members.map((m) => m.start),
    (km, i) => {
      const { mode } = room.members[i]
      const traffic = mode === 'drive' ? 1 + (rush ? 0.44 : 0.1) * (room.avoid ? 0.82 : 1) : 1
      return overhead[mode] + ((km * 60 * detour[mode]) / speedKph[mode]) * traffic
    },
  )
}
export function estimate(member: Member, dest: Point, time: string, rain = false, avoid = true): Trip {
  const { mode, start } = member
  const d = distance(start, dest)
  const km = roundKm(d * detour[mode])
  const base = speedKph[mode],
    extra = overhead[mode]
  const delay =
    mode === 'drive'
      ? Math.round(
          (km / base) * 60 * ((isRush(time) ? 0.44 : 0.1) + (rain ? 0.18 : 0)) * (avoid ? 0.82 : 1),
        )
      : 0
  const minutes =
    d < 0.08
      ? 1
      : Math.max(2, Math.round(((km * 60) / base) * (rain && mode !== 'drive' ? 1.15 : 1) + extra + delay))
  return { userId: member.id, minutes, km, delay, mode, source: 'estimate' }
}

type Edge = {
  to: number
  road: number
  km: number
  factor: number
  level: number
  reverse: boolean
  against: boolean
  geometry: number[]
}
type Network = {
  x: number[]
  y: number[]
  edges: Edge[][]
  cells: Map<number, number[]>
  unitX: number
  core: Partial<Record<'drive' | 'walk', Uint8Array>>
}
// Lazily build networks and bound memory for a small shared server.
const networks = new Map<string, Network>()
function networkFor(city: string) {
  const net = networks.get(city) ?? makeNetwork(city)
  networks.delete(city)
  networks.set(city, net)
  if (networks.size > 3) networks.delete(networks.keys().next().value!)
  return net
}
const cell = (x: number, y: number) => Math.floor(x / 400) * 1e5 + Math.floor(y / 400)
const roadCoord = (p: Point) => [(p.lng - 121) * 1e5, (p.lat - 31) * 1e5]
const localKm = (x: number, y: number, unitX: number) => Math.hypot(x * unitX, y * 0.001112)
const key = (x: number, y: number) => x * 1e5 + y

// Compress curves between consecutive intersections, keeping geometry for the map.
function makeNetwork(city: string): Network {
  const mapData = loadCityMap(city)
  const unitX = 0.0011132 * Math.cos((cityByName(city).center.lat * Math.PI) / 180)
  const nodes = new Map<number, number>(),
    seen = new Set<number>(),
    intersections = new Set<number>()
  const edges: Edge[][] = [],
    xx: number[] = [],
    yy: number[] = [],
    cells = new Map<number, number[]>()
  for (const [, , , pts] of mapData.roads) {
    for (let i = 0; i < pts.length; i += 2) {
      const k = key(pts[i], pts[i + 1])
      if (seen.has(k)) intersections.add(k)
      seen.add(k)
    }
  }
  const index = (x: number, y: number) => {
    const k = key(x, y)
    if (nodes.has(k)) return nodes.get(k)!
    const id = xx.length,
      c = cell(x, y)
    xx.push(x)
    yy.push(y)
    edges.push([])
    nodes.set(k, id)
    if (!cells.has(c)) cells.set(c, [])
    cells.get(c)!.push(id)
    return id
  }
  mapData.roads.forEach(([level, , direction, pts], road) => {
    let start = 0,
      km = 0
    const factor = roadPressure(city, level, pts)
    for (let i = 2; i < pts.length; i += 2) {
      km += localKm(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1], unitX)
      if (i < pts.length - 2 && !intersections.has(key(pts[i], pts[i + 1]))) continue
      const a = index(pts[start], pts[start + 1]),
        b = index(pts[i], pts[i + 1])
      const data = { km, level, road, geometry: pts.slice(start, i + 2), factor }
      if (a !== b) {
        edges[a].push({ ...data, to: b, reverse: false, against: direction < 0 })
        edges[b].push({ ...data, to: a, reverse: true, against: direction > 0 })
      }
      start = i
      km = 0
    }
  })
  return { x: xx, y: yy, edges, cells, unitX, core: {} }
}
function usable(edge: Edge, mode: Mode) {
  return mode === 'drive' ? edge.level <= 7 && !edge.against : edge.level > 1
}
// The nearest road can be a disconnected service lane or the end of a
// one-way street clipped by the map border. Restrict snapping to the largest
// strongly connected component, without inventing links between streets.
// Iterative Kosaraju traversal avoids exceeding the JS stack in large cities.
function connectedCore(net: Network, mode: Mode) {
  const edges = net.edges
  const n = edges.length,
    seen = new Uint8Array(n),
    order: number[] = [],
    offset = new Uint32Array(n)
  const incoming: number[][] = Array.from({ length: n }, () => [])
  for (let u = 0; u < n; u++) for (const e of edges[u]) if (usable(e, mode)) incoming[e.to].push(u)
  for (let u = 0; u < n; u++) {
    if (seen[u]) continue
    const stack = [u]
    seen[u] = 1
    while (stack.length) {
      const at = stack[stack.length - 1]
      if (offset[at] === edges[at].length) {
        order.push(stack.pop()!)
        continue
      }
      const e = edges[at][offset[at]++]
      if (!seen[e.to] && usable(e, mode)) {
        stack.push(e.to)
        seen[e.to] = 1
      }
    }
  }
  seen.fill(0)
  let largest: number[] = []
  for (let i = n - 1; i >= 0; i--) {
    const first = order[i]
    if (seen[first]) continue
    seen[first] = 1
    const component = [first]
    for (let j = 0; j < component.length; j++) {
      for (const u of incoming[component[j]]) {
        if (!seen[u]) {
          seen[u] = 1
          component.push(u)
        }
      }
    }
    if (component.length > largest.length) largest = component
  }
  const mask = new Uint8Array(n)
  for (const node of largest) mask[node] = 1
  return mask
}
function nearest(net: Network, p: Point, mode: Mode) {
  const core = (net.core[mode === 'drive' ? 'drive' : 'walk'] ??= connectedCore(net, mode))
  const [x, y] = roadCoord(p)
  let best = -1,
    gap = 0.55
  for (let dx = -2; dx <= 2; dx++)
    for (let dy = -2; dy <= 2; dy++) {
      const bucket = net.cells.get(cell(x + dx * 400, y + dy * 400))
      if (!bucket) continue
      for (const node of bucket) {
        const d = localKm(net.x[node] - x, net.y[node] - y, net.unitX)
        if (d < gap && core[node] && net.edges[node].some((e) => usable(e, mode) && e.level > 1)) {
          best = node
          gap = d
        }
      }
    }
  return { node: best, gap }
}
class MinHeap {
  items: { n: number; cost: number }[] = []
  push(n: number, cost: number) {
    const a = this.items
    let i = a.length
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (a[parent].cost <= cost) break
      a[i] = a[parent]
      i = parent
    }
    a[i] = { n, cost }
  }
  pop() {
    const a = this.items,
      root = a[0],
      last = a.pop()!
    if (a.length) {
      let i = 0
      while (i * 2 + 1 < a.length) {
        let c = i * 2 + 1
        if (c + 1 < a.length && a[c + 1].cost < a[c].cost) c++
        if (last.cost <= a[c].cost) break
        a[i] = a[c]
        i = c
      }
      a[i] = last
    }
    return root
  }
}
export function offlineTrips(
  member: Member,
  places: Restaurant[],
  time: string,
  rain: boolean,
  avoid: boolean,
): Trip[] {
  const fallback = (r: Restaurant) => estimate(member, r, time, rain, avoid)
  const { start, mode } = member
  if (mode === 'transit' || !places.length) return places.map(fallback)
  const net = networkFor(places[0].city)
  const origin = nearest(net, start, mode)
  if (origin.node < 0) return places.map(fallback)
  const ends = places.map((dest) => nearest(net, dest, mode))
  const pending = new Set(ends.map((e) => e.node).filter((i) => i >= 0))
  const n = net.x.length,
    dist = new Float64Array(n).fill(Infinity)
  const delays = new Float64Array(n),
    km = new Float64Array(n),
    duration = new Float64Array(n)
  const parent = new Int32Array(n).fill(-1),
    prev: Edge[] = []
  const q = new MinHeap()
  const speeds = [55, 43, 29, 25, 21, 18, 17, 13]
  const rush = isRush(time)
  dist[origin.node] = 0
  q.push(origin.node, 0)
  while (pending.size && q.items.length) {
    const { n: v, cost } = q.pop()
    if (cost > dist[v]) continue
    pending.delete(v)
    for (const edge of net.edges[v]) {
      if (!usable(edge, mode)) continue
      const w = edge.to
      const speed = mode === 'drive' ? speeds[edge.level] : mode === 'bike' ? 13 : 4.6
      const base = (60 * edge.km) / speed
      const slow = mode === 'drive' ? base * slowRatio(edge.factor, rush, rain) : 0
      const turn = mode === 'drive' && prev[v] && prev[v].road !== edge.road ? 0.11 : 0
      const actual = base * (rain && mode !== 'drive' ? 1.15 : 1) + turn + slow
      const value = cost + actual + (avoid ? slow * 0.7 : 0)
      if (value >= dist[w]) continue
      dist[w] = value
      delays[w] = delays[v] + slow
      duration[w] = duration[v] + actual
      km[w] = km[v] + edge.km
      prev[w] = edge
      parent[w] = v
      q.push(w, value)
    }
  }
  return places.map((r, j) => {
    const { node, gap } = ends[j]
    if (node < 0 || !isFinite(dist[node])) return fallback(r)
    const linear = distance(start, r),
      connector = gap + origin.gap
    const length = km[node] + connector
    // Never turn a disconnected subgraph into an implausible detour.
    if (linear < 0.1 || length > Math.max(2, linear * 3)) return fallback(r)
    const mins = duration[node] + (connector * 60) / (mode === 'drive' ? 14 : mode === 'bike' ? 12 : 4.6)
    const path: number[] = [r.lng, r.lat]
    let at = node
    while (parent[at] >= 0) {
      const e = prev[at],
        g = e.geometry
      const step = e.reverse ? 2 : -2
      for (let t = e.reverse ? 0 : g.length - 2; t >= 0 && t < g.length; t += step) {
        const lng = 121 + g[t] / 1e5,
          lat = 31 + g[t + 1] / 1e5
        if (lng !== path[path.length - 2] || lat !== path[path.length - 1]) path.push(lng, lat)
      }
      at = parent[at]
    }
    path.push(start.lng, start.lat)
    return {
      userId: member.id,
      minutes: Math.max(1, Math.round(mins + (mode === 'drive' ? 5 : mode === 'bike' ? 2 : 0))),
      km: roundKm(length),
      delay: Math.round(delays[node]),
      mode,
      source: 'network',
      path,
    }
  })
}
