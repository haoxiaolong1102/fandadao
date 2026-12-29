import type { CityRecords } from '../../server/catalog-source'
import type { MapData } from '../../shared/domain'
import { loadMap, readCompressed } from '../map/render'

const records = new Map<string, CityRecords>()
const maps = new Map<string, MapData>()
let catalog: Promise<void> | undefined
async function init() {
  const [shanghai, all] = await Promise.all([
    readCompressed<CityRecords>('./local/places.json.gz'),
    readCompressed<Record<string, CityRecords>>('./local/cities.json.gz'),
  ])
  records.set('上海', shanghai)
  for (const [key, value] of Object.entries(all)) records.set(key, value)
}
export async function ready(city: string) {
  if (!catalog)
    catalog = init().catch((e) => {
      catalog = undefined
      throw e
    })
  const [map] = await Promise.all([loadMap(city), catalog])
  maps.set(city, map)
  if (maps.size > 2) maps.delete(maps.keys().next().value!)
}
export function loadCityMap(city: string) {
  const map = maps.get(city)
  if (!map) throw Error('请联网加载这座城市的地图')
  return map
}
export function localData(city: string) {
  const data = records.get(city)
  if (!data) throw Error('请联网加载餐厅数据')
  return data
}
