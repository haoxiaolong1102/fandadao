/** Run 'npx tsx scripts/city-data.ts' from the project root.
 * Collect a small city-center excerpt of OpenStreetMap, distributed via
 * OpenFreeMap / OpenMapTiles. Vector data and POIs are ODbL. See docs/data.md.
 */
import Pbf from 'pbf'
import { VectorTile } from '@mapbox/vector-tile'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { cities } from '../shared/cities'
import type { MapData } from '../shared/domain'
const endpoint = (
  (await (await fetch('https://tiles.openfreemap.org/planet')).json()) as { tiles: string[] }
).tiles[0]
console.log(endpoint)
const roadKinds = [
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'minor',
  'service',
  'living_street',
  'path',
  'track',
]
const write = (file: string, value: unknown) =>
  writeFileSync(file, gzipSync(JSON.stringify(value), { level: 9 }))
const points: Record<string, { foods: (string | number)[][]; places: (string | number)[][] }> = {}
for (const city of cities.slice(1)) {
  const data: MapData = {
    roads: [],
    water: [],
    green: [],
    campus: [],
    streams: [],
    rail: [],
    metro: [],
    roadNames: [],
  }
  const foods = new Map<number, (string | number)[]>(),
    places = new Map<string, (string | number)[]>(),
    stops = new Set<string>()
  const jobs: (() => Promise<void>)[] = []
  for (const z of [13, 14]) {
    const n = 2 ** z
    const cx = ((city.center.lng + 180) / 360) * n,
      cy = ((1 - Math.asinh(Math.tan((city.center.lat * Math.PI) / 180)) / Math.PI) / 2) * n
    const radius = z === 13 ? 2.3 : 2.25
    for (let x = Math.floor(cx - radius); x <= cx + radius; x++)
      for (let y = Math.floor(cy - radius); y <= cy + radius; y++) {
        jobs.push(async () => {
          const url = endpoint.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
          let raw
          for (let i = 0; i < 3; i++) {
            try {
              const response = await fetch(url, { signal: AbortSignal.timeout(18000) })
              if (!response.ok) throw Error(String(response.status))
              raw = await response.arrayBuffer()
              break
            } catch (e) {
              if (i === 2) throw e
            }
          }
          if (!raw) return
          const vt = new VectorTile(new Pbf(raw))
          for (const layer of z === 14
            ? ['poi']
            : [
                'transportation',
                'transportation_name',
                'landuse',
                'landcover',
                'park',
                'water',
                'waterway',
                'poi',
              ]) {
            const ly = vt.layers[layer]
            if (!ly) continue
            const pack = ({ x: i, y: j }: { x: number; y: number }) => [
              Math.round((((x + i / ly.extent) / n) * 360 - 180 - 121) * 1e5),
              Math.round(
                ((180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + j / ly.extent)) / n))) -
                  31) *
                  1e5,
              ),
            ]
            for (let j = 0; j < ly.length; j++) {
              const f = ly.feature(j),
                p = f.properties
              const name = String(p['name:zh-Hans'] || p['name:zh'] || p.name || '')
              const k = String(p.class)
              if (layer === 'poi') {
                if (!name || !/[\u4e00-\u9fff]/.test(name)) continue
                const [a, b] = pack(f.loadGeometry()[0][0])
                if (z === 13 && k === 'railway' && !stops.has(name)) {
                  data.metro.push([name, a, b])
                  stops.add(name)
                }
                if (z === 14 && ['restaurant', 'fast_food'].includes(k))
                  foods.set(f.id ?? a * 1e7 + b, [name, a, b, '', ''])
                if (
                  z === 14 &&
                  ['park', 'university', 'hospital', 'mall', 'attraction', 'museum', 'stadium'].includes(k)
                )
                  places.set(name, [name, a, b])
                continue
              }
              for (const line of f.loadGeometry()) {
                if (line.length < 2) continue
                const pts = line.flatMap(pack)
                if (layer === 'water') data.water.push(pts)
                if (layer === 'waterway') data.streams.push([name, k === 'river' ? 1 : 0, pts])
                if (layer === 'landuse' && ['university', 'hospital', 'college', 'school'].includes(k))
                  data.campus.push(pts)
                if (
                  layer === 'park' ||
                  ['grass', 'wood', 'park', 'pitch', 'forest', 'garden', 'cemetery'].includes(k)
                )
                  data.green.push(pts)
                const level = roadKinds.indexOf(k)
                if (layer === 'transportation') {
                  if (k === 'rail') data.rail.push(pts)
                  if (level > -1) data.roads.push([level, '', Number(p.oneway) || 0, pts])
                }
                if (layer === 'transportation_name' && name && level >= 0 && level <= 4)
                  data.roadNames!.push([level, name, 0, pts])
              }
            }
          }
        })
      }
  }
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (jobs.length) await jobs.shift()!()
    }),
  )
  points[city.name] = { foods: [...foods.values()], places: [...places.values()] }
  write('public/maps/' + city.adcode + '.json.gz', data)
  console.log(city.name, foods.size, places.size, stops.size, data.roads.length)
}
write('server/data/cities.json.gz', points)
