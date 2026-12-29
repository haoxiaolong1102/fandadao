import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cityByName } from '../shared/cities'
import type { MapData } from '../shared/domain'

export type CityRecords = {
  foods: [string, number, number, string, string][]
  places: [string, number, number][]
}
const root = process.env.DINE_BUNDLE_DIR
const unzip = (path: string) => JSON.parse(gunzipSync(readFileSync(path)).toString())
const catalog = (name: string) => unzip(resolve(root || 'server', 'data', name + '.json.gz'))
const shanghai: CityRecords = catalog('places')
const rest: Record<string, CityRecords> = catalog('cities')
export const localData = (city: string) => (city === '上海' ? shanghai : rest[city])
export function loadCityMap(city: string): MapData {
  const filename = city === '上海' ? 'shanghai' : cityByName(city).adcode
  return unzip(resolve(root ? resolve(root, 'www') : 'public', 'maps', filename + '.json.gz'))
}
