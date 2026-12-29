import { strict as assert } from 'node:assert'
import test from 'node:test'
import { cities } from '../shared/cities'
import { dateInChina, nextDinner, budgetOf, type Room, type Weather, type Trip } from '../shared/domain'
import { distance, meetingCenter, forAmap, fromAmap, navigation } from '../shared/geo'
import { examples, sampleGroup, defaultPrefs } from '../server/demo'
import { meetingFor, offlineTrips } from '../server/routes'
import { scoreChoice, recommend, eligible } from '../server/recommend'
import { localPlaces, nearbyFood } from '../server/locations'
import { decodeWeather } from '../server/providers'

process.env.AMAP_WEB_KEY = ''
const warm: Weather = {
  time: '2026-04-10T18:00',
  temp: 27,
  code: 1,
  rain: false,
  description: '晴',
  source: 'Open-Meteo',
  forecast: true,
}
function newDemo(): Room {
  return {
    ...defaultPrefs(),
    members: sampleGroup({ id: 'host', name: '小满', avatar: 0 }, '上海'),
    votes: {},
    id: 'demo-test',
    host: 'host',
    revision: 1,
    created: 0,
    invite: 'token',
    demo: true,
    messages: [],
    extra: [],
    reviews: [],
  }
}
test('China calendar rolls over at local midnight', () => {
  assert.equal(dateInChina(0, Date.parse('2026-05-30T15:59:59Z')), '2026-05-30')
  assert.equal(dateInChina(0, Date.parse('2026-05-30T16:00:00Z')), '2026-05-31')
})
test('example invitations and new dinners round up to an upcoming time in China', () => {
  assert.deepEqual(nextDinner(Date.parse('2026-12-27T04:00:00Z')), { date: '2026-12-27', time: '19:00' })
  assert.deepEqual(nextDinner(Date.parse('2026-12-27T11:03:00Z')), { date: '2026-12-27', time: '20:00' })
  assert.deepEqual(nextDinner(Date.parse('2026-12-31T14:00:00Z')), { date: '2027-01-01', time: '19:00' })
})
test('meeting center respects identical points, symmetry, and outliers', () => {
  const a = { lng: 121.5, lat: 31 },
    b = { lng: 121.5, lat: 31.1 }
  assert.deepEqual(meetingCenter([a]), a)
  assert.ok(distance(meetingCenter([a, a, a]), a) < 0.001)
  assert.ok(distance(meetingCenter([a, b]), { lng: 121.5, lat: 31.05 }) < 0.01)
  const c = meetingCenter([a, a, b])
  assert.ok(distance(c, b) < 6)
  assert.throws(() => meetingCenter([]))
})
test('a walking guest shifts the initial search toward their side of town', () => {
  const room = newDemo()
  room.members = room.members.slice(0, 2)
  const origin = room.members[0].start
  const midpoint = meetingFor(room)
  assert.ok(distance(midpoint, meetingCenter(room.members.map((m) => m.start))) < 0.02)
  room.members[0].mode = 'walk'
  const walk = meetingFor(room)
  assert.ok(distance(walk, origin) < distance(midpoint, origin) * 0.8)
})
test('WGS84 / GCJ-02 boundary round trips within a meter', () => {
  for (const c of cities) {
    const delta = distance(fromAmap(forAmap(c.center)), c.center)
    assert.ok(delta < 0.001)
    assert.ok(distance(c.center, forAmap(c.center)) > 0.04)
  }
  assert.match(navigation(examples[0], 'transit'), /mode=bus/)
  assert.match(navigation(examples[0], 'bike'), /mode=ride/)
})
test('each city contains searchable local restaurants, transport stops, and meeting points', () => {
  for (const city of cities) {
    assert.ok(nearbyFood(city.name, city.center).length >= 30)
    assert.ok(localPlaces(city.name, '').some((p) => p.name === city.center.name))
    assert.ok(localPlaces(city.name, city.center.name).length >= 1)
  }
})
test('Shanghai road estimates produce connected paths and change with departure conditions', () => {
  const m = newDemo().members[0]
  const peak = offlineTrips(m, examples, '18:30', false, true)
  const empty = offlineTrips(m, examples, '13:00', false, true)
  const rainy = offlineTrips(m, examples, '18:30', true, true)
  assert.ok(
    peak.every(
      (t, i) =>
        t.source === 'network' && t.km > distance(m.start, examples[i]) - 0.15 && t.path!.length > 3,
    ),
  )
  assert.ok(peak[0].minutes > empty[0].minutes)
  assert.ok(rainy[0].minutes > peak[0].minutes)
  assert.deepEqual(peak[0].path?.slice(-2), [m.start.lng, m.start.lat])
  assert.deepEqual(peak[0].path?.slice(0, 2), [examples[0].lng, examples[0].lat])
  assert.ok(
    offlineTrips({ ...m, mode: 'walk' }, examples, '18:00', false, true)[0].minutes > peak[0].minutes,
  )
})
test('ranking favors the shorter worst trip if two group averages are equal', () => {
  const room = newDemo()
  const trips = (mins: number[]): Trip[] =>
    mins.map((minutes, i) => ({
      userId: String(i),
      minutes,
      source: 'estimate',
      km: 1,
      mode: 'drive',
      delay: 0,
    }))
  const fair = scoreChoice(room, examples[0], trips([20, 20, 20]), warm)
  const far = scoreChoice(room, examples[0], trips([5, 5, 50]), warm)
  assert.equal(fair.avg, far.avg)
  assert.ok(fair.score > far.score)
})
test('budgets and hard cuisine filters use real prices when known', async () => {
  const room = newDemo()
  room.members[1].limit = 109
  assert.equal(budgetOf(room), 109)
  assert.ok(!eligible(room, examples[0]))
  assert.ok(eligible(room, examples[1]))
  const plan = await recommend(room, null)
  assert.ok(plan.choices.every((c) => c.restaurant.price! >= 80 && c.restaurant.price! <= 109))
  room.cuisines = ['火锅']
  assert.deepEqual(
    (await recommend(room, null)).choices.map((c) => c.restaurant.category),
    ['火锅'],
  )
  room.high = 81
  assert.equal((await recommend(room, null)).choices.length, 0)
})
test('weather affects ranking, and all outputs include every member', async () => {
  const room = newDemo(),
    cold = { ...warm, temp: 5 }
  const a = await recommend(room, cold),
    b = await recommend(room, warm)
  for (const c of a.choices) assert.equal(c.trips.length, 3)
  assert.equal(a.choices[0].restaurant.category, '火锅')
  assert.ok(
    a.choices[0].score > b.choices.find((c) => c.restaurant.id === a.choices[0].restaurant.id)!.score,
  )
  assert.ok(!a.live)
  assert.equal(decodeWeather(0), '晴')
  assert.equal(decodeWeather(63), '中雨')
})
test('lower individual cap overrides the requested minimum without an inverted range', async () => {
  const room = newDemo()
  room.members[2].limit = 50
  const p = await recommend(room, null)
  assert.ok(p.choices.length > 0)
  assert.equal(p.budget, 50)
  assert.ok(p.choices.every((c) => c.restaurant.price! <= 50))
})
test('nominations stay on the ballot even far away and avoid crowding the top choices with one chain', async () => {
  const room = newDemo()
  room.demo = false
  room.low = 0
  room.extra = [
    {
      ...examples[0],
      source: 'custom',
      name: '饭友的提名',
      id: 'user-shop',
      lng: 121.51891,
      lat: 31.18911,
    },
  ]
  const p = await recommend(room, null)
  assert.equal(p.choices[0].restaurant.id, 'user-shop')
  assert.equal(p.choices[0].reason, '饭友提名')
  assert.equal(new Set(p.choices.slice(0, 3).map((c) => c.restaurant.name)).size, 3)
})
test('central city routes are connected or explicitly identified as estimates', async () => {
  for (const city of cities) {
    const room = {
      ...newDemo(),
      city: city.name,
      members: sampleGroup({ id: 'host', name: '小满', avatar: 0 }, city.name),
    }
    const plan = await recommend(room, null)
    const trips = plan.choices.flatMap((c) => c.trips)
    const connected = trips.filter((t) => t.source === 'network')
    assert.ok(plan.choices.length >= 3)
    assert.ok(connected.length / trips.length > 0.75, city.name + ' road coverage')
    assert.ok(connected.every((t) => t.path && t.path.length >= 4 && t.minutes >= 1))
    assert.ok(trips.every((t) => t.source === 'network' || t.source === 'estimate'))
  }
})
