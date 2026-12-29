import type { Category, Member, Restaurant, Room } from '../shared/domain'

// Content-based nearest-neighbour recommender. Cuisine features reflect food
// styles, not allergens or dietary guarantees. No location or user data leaves
// the service for taste matching.
const tags: Record<Category, string[]> = {
  火锅: ['热食', '围炉', '分享', '浓味'],
  粤菜: ['清淡', '分享', '蒸点'],
  烤肉: ['围炉', '炙烤', '分享', '浓味'],
  江浙菜: ['清淡', '分享', '时令'],
  川菜: ['麻辣', '分享', '浓味'],
  湘菜: ['辛辣', '浓味', '分享'],
  小吃快餐: ['快餐', '主食'],
  京菜: ['分享', '炙烤', '热食'],
  西餐: ['主食', '烘烤'],
  日料: ['清淡', '炙烤', '米饭'],
  素食: ['蔬菜', '时令', '清淡'],
  海鲜: ['时令', '蒸鲜', '分享'],
  家常菜: ['时令', '热食', '分享'],
  其他: [],
}
function similarity(a: Category, b: Category) {
  if (a === b) return 1
  const overlap = tags[a].filter((tag) => tags[b].includes(tag)).length
  return (0.22 * overlap) / Math.sqrt(Math.max(1, tags[a].length * tags[b].length))
}
type Point = { category: Category; label: number; weight: number }
function sample(m: Member, room: Room, restaurants: Restaurant[]) {
  const rows: Point[] = m.tastes.map((category) => ({ category, label: 1, weight: 2 }))
  for (const v of room.reviews) {
    if (v.user.id !== m.id || v.rating === 3) continue
    const item = restaurants.find((r) => r.id === v.restaurantId)
    if (item) rows.push({ category: item.category, label: (v.rating - 3) / 2, weight: 1 })
  }
  return rows
}
// In the absence of preference examples, return neutral instead of inventing
// preferences. k=3 and inverse-distance weighting favour explicit matches.
export function groupAffinities(room: Room, restaurants: Restaurant[]) {
  const samples = room.members.map((m) => sample(m, room, restaurants))
  const affinities = new Map<Category, number>()
  for (const { category } of restaurants) {
    if (affinities.has(category)) continue
    const predictions = samples.map((rows) => {
      const nearest = rows
        .map((row) => ({ ...row, sim: similarity(category, row.category) }))
        .filter((row) => row.sim > 0)
        .sort((a, b) => b.sim - a.sim)
        .slice(0, 3)
      let weights = 0,
        sum = 0
      for (const n of nearest) {
        const weight = n.weight / (1.03 - n.sim)
        sum += weight * n.sim * n.label
        weights += weight
      }
      return weights ? sum / weights : 0
    })
    affinities.set(category, predictions.reduce((a, b) => a + b, 0) / room.members.length)
  }
  return affinities
}
