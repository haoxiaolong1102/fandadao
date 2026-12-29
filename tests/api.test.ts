import test from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cities } from '../shared/cities'
import { dateInChina, feedback, type State, type Plan, type Restaurant } from '../shared/domain'
import { startTestServer } from './server'

function client(base: () => string) {
  let cookie = ''
  return async function request<T = State>(path: string, body?: unknown, expected = 200): Promise<T> {
    const res = await fetch(base() + '/api' + path, {
      headers: { Cookie: cookie, 'X-Fandazi': '1', 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    })
    const next = res.headers.get('set-cookie')
    if (next) cookie = next.split(';')[0]
    assert.equal(res.status, expected, path + ' returned ' + res.status)
    return res.json() as Promise<T>
  }
}
const prefs = {
  title: '一起下班',
  date: dateInChina(1),
  time: '19:00',
  city: '上海',
  low: 0,
  high: 150,
  avoid: true,
  cuisines: [],
}
const member = (idx: number) => ({ start: cities[0].places[idx], mode: 'drive', tastes: [], limit: 0 })
const friend = { profile: { name: '朋友', avatar: 2 }, member: member(2) }

test('invitation preview, organizer controls, simultaneous votes, and removal', async (t) => {
  const service = await startTestServer()
  t.after(service.stop)
  const host = client(() => service.base),
    guest = client(() => service.base),
    visitor = client(() => service.base)
  const home = await host('/state')
  assert.ok(home.current.demo)
  await host('/rooms', { prefs: { ...prefs, low: 260 }, member: member(1) }, 400)
  await host('/rooms', { prefs, member: { ...member(0), start: cities[1].center } }, 400)
  const { current: r } = await host('/rooms', { prefs, member: member(1) })
  const action = '/rooms/' + r.id + '/action',
    plan = '/rooms/' + r.id + '/plan'
  const invite = '/invite?code=' + r.invite
  const preview = await guest<{ preview: Record<string, unknown> }>(invite)
  assert.equal(preview.preview.count, 1)
  for (const privateField of ['members', 'messages', 'reviews', 'start', 'votes', 'invite'])
    assert.ok(!(privateField in preview.preview))
  await guest('/state?room=' + r.id, undefined, 403)
  await guest(plan, undefined, 403)
  await visitor(invite)
  const joined = await guest('/join', { invite: r.invite, ...friend })
  assert.equal(joined.current.members.length, 2)
  assert.equal((await guest('/join', { invite: r.invite, ...friend })).current.members.length, 2)
  await guest(action, { type: 'edit', patch: { high: 999 } }, 403)
  await guest(action, { type: 'start', target: home.me.id, member: member(0) }, 403)
  await host(action, { type: 'start', target: joined.me.id, member: member(0) }, 403)
  await host(action, { type: 'edit', patch: { city: '南京' } }, 400)
  await host(action, { type: 'edit', patch: { low: 170 } }, 400)
  await host(action, { type: 'edit', revision: r.revision, patch: { low: 77 } }, 409)
  const p = await host<Plan>(plan)
  assert.ok(p.choices.length > 2 && p.choices.every((c) => c.trips.length === 2))
  assert.ok(p.choices.every((c) => c.restaurant.source === 'osm'))
  const restaurantId = p.choices[1].restaurant.id
  await guest(action, { type: 'final', restaurantId }, 403)
  await host(action, { type: 'final', restaurantId: 'missing-id' }, 409)
  const vote = { type: 'vote', restaurantId, enabled: true }
  await Promise.all([
    host(action, vote),
    guest(action, vote),
    guest(action, { type: 'message', text: '我想吃这个' }),
  ])
  const voted = await guest(action, vote)
  assert.equal(voted.current.votes[restaurantId].length, 2)
  assert.ok(voted.current.messages.some((m) => m.text === '我想吃这个'))
  const result = await host(action, { type: 'final', restaurantId })
  assert.equal(result.current.final?.name, p.choices[1].restaurant.name)
  await guest(action, vote, 409)
  await guest(action, { type: 'review', restaurantId: 'missing-id', rating: 5, text: '热菜' }, 409)
  await guest(action, { type: 'reopen' }, 403)
  await host(action, { type: 'reopen' })
  const removed = await host(action, { type: 'remove', memberId: joined.me.id })
  assert.notEqual(removed.current.invite, r.invite)
  assert.equal(removed.current.members.length, 1)
  assert.deepEqual(removed.current.votes[restaurantId], [home.me.id])
  await visitor('/join', { invite: r.invite, ...friend }, 404)
  await guest(plan, undefined, 403)
  await guest('/state?room=' + r.id, undefined, 403)
  assert.ok(!(await guest('/state')).rooms.some((room) => room.id === r.id))
})

test('friend reports supply missing prices, stay local to a room and survive a restart', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'fandazi-'))
  const db = join(folder, 'dinner.sqlite')
  let service = await startTestServer(db)
  t.after(async () => {
    await service.stop()
    await rm(folder, { recursive: true, force: true })
  })
  const host = client(() => service.base),
    guest = client(() => service.base)
  await host('/state')
  const { current: r } = await host('/rooms', { prefs, member: member(1) })
  await guest('/invite?code=' + r.invite)
  await guest('/join', { invite: r.invite, ...friend })
  const action = '/rooms/' + r.id + '/action',
    plan = '/rooms/' + r.id + '/plan'
  const venue: Restaurant = (await host<Plan>(plan)).choices[0].restaurant
  assert.equal(venue.price, undefined)
  await host(action, { type: 'add', restaurant: venue })
  await host('/favorite', { restaurant: venue, enabled: true })
  const comment = { type: 'review', restaurantId: venue.id, rating: 4, text: '可以点几个小菜', price: 120 }
  await guest(action, { ...comment, price: -5 }, 400)
  await guest(action, { ...comment, rating: 7 }, 400)
  await guest(action, { ...comment, restaurantId: 'other-id' }, 409)
  await guest(action, comment)
  await guest(action, { ...comment, rating: 5, price: 110 })
  const now = await host(action, { ...comment, price: 90 })
  const stats = feedback(now.current.reviews, venue)
  assert.equal(stats.entries.length, 2)
  assert.equal(stats.localPrice, 100)
  assert.equal(stats.rating, 4.5)
  assert.equal(now.favorites[0].price, undefined)
  await host(action, { type: 'edit', patch: { high: 99 } })
  assert.ok(!(await host<Plan>(plan)).choices.some((c) => c.restaurant.id === venue.id))
  await host(action, { type: 'edit', patch: { high: 100 } })
  assert.equal((await host<Plan>(plan)).choices[0].restaurant.id, venue.id)
  await service.stop()
  service = await startTestServer(db)
  const restored = await host('/state')
  assert.equal(restored.current.id, r.id)
  assert.equal(restored.favorites[0].id, venue.id)
  assert.equal(restored.current.reviews.length, 2)
  assert.ok(!(await guest('/state')).favorites.length)
  await guest(action, { type: 'leave' })
  const copy = await host('/rooms', { prefs, member: member(1) })
  assert.deepEqual(copy.current.reviews, [])
  assert.equal(feedback(copy.current.reviews, copy.favorites[0]).rating, undefined)
})
