import { cityByName } from './cities'
import { toLocal } from './domain'
import { distance } from './geo'

export function isRush(time: string) {
  const [h, m] = time.split(':').map(Number)
  const minutes = 60 * h + m
  return (minutes >= 1020 && minutes <= 1170) || (minutes >= 450 && minutes <= 570)
}

// This is a simulation, not observed congestion. Both the local route solver
// and the road overlay use the very same road class and distance to downtown.
export function roadPressure(city: string, level: number, points: number[]) {
  const mid = Math.floor(points.length / 4) * 2
  const downtown = cityByName(city).center
  const km = distance(toLocal(points[mid], points[mid + 1]), downtown)
  const base = [0.16, 0.22, 0.34, 0.25, 0.19, 0.16, 0.13, 0.11][level] ?? 0.1
  return base + 0.22 * Math.max(0, 1 - km / 6)
}

export function slowRatio(pressure: number, rush: boolean, rain: boolean) {
  return pressure * (rush ? 1 : 0.32) + (rain ? 0.2 : 0)
}
