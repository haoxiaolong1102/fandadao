import test from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { cities } from '../shared/cities'
import { dateInChina, type State } from '../shared/domain'
import { interpretFix } from '../shared/fix'
import { startTestServer } from './server'

type ClientOptions = { origin?: string; status?: number; cookie?: string }
function browser(base: () => string) {
  let cookie = ''
  return {
    cookie: () => cookie,
    async send(
      path: string,
      body?: unknown,
      { status = 200, origin, cookie: manual }: ClientOptions = {},
    ): Promise<State> {
      const r = await fetch(base() + '/api/' + path, {
        headers: {
          Cookie: manual ?? cookie,
          'Content-Type': 'application/json',
          'X-Fandazi': '1',
          Origin: origin ?? base(),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body), method: 'POST' }),
      })
      assert.equal(r.status, status, path)
      assert.equal(r.headers.get('cache-control'), 'no-store')
      const next = r.headers.get('set-cookie')
      if (next && manual === undefined) {
        assert.match(next, /HttpOnly/i)
        assert.match(next, /SameSite=Lax/i)
        cookie = next.split(';')[0]
      }
      return (await r.json()) as State
    },
  }
}
const member = (idx: number) => ({ start: cities[0].places[idx], mode: 'drive', tastes: [], limit: 0 })
const prefs = {
  title: '跨端测试',
  date: dateInChina(1),
  city: '上海',
  time: '19:00',
  low: 75,
  high: 148,
  cuisines: [],
  avoid: true,
}
test('register retains rooms, rotates session, survives restart, protects guest data on logout', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dine-account-'))
  const path = join(dir, 'temporary.sqlite')
  let service = await startTestServer(path)
  t.after(async () => {
    await service.stop()
    await rm(dir, { recursive: true, force: true })
  })
  const a = browser(() => service.base),
    b = browser(() => service.base)
  const account = { login: 'User_A1', password: 'Test-only-dining-8107' }
  const preview = await a.send('state')
  assert.equal(preview.identity?.kind, 'guest')
  const before = a.cookie()
  const created = await a.send('rooms', { prefs, member: member(0) })
  await a.send('account/register', account, { status: 403, origin: 'https://outside.invalid' })
  await a.send('account/register', { ...account, password: 'short' }, { status: 400 })
  await a.send('account/register', { ...account, login: 'bad id' }, { status: 400 })
  const stored = await a.send('account/register', account)
  assert.deepEqual(stored.identity, { kind: 'local', login: 'user_a1' })
  assert.equal(stored.me.id, preview.me.id)
  assert.equal(stored.current.id, created.current.id)
  assert.notEqual(before, a.cookie())
  assert.equal((await a.send('state', undefined, { cookie: before })).identity?.kind, 'guest')
  await a.send('account/register', account, { status: 409 })
  await b.send('state')
  const guest = await b.send('rooms', { prefs: { ...prefs, title: '访客的饭局' }, member: member(1) })
  await b.send('account/register', { ...account, login: 'USER_A1' }, { status: 409 })
  await b.send('account/login', { ...account, password: 'invalid-password' }, { status: 401 })
  await b.send('account/login', { ...account, login: 'missing' }, { status: 401 })
  assert.equal((await b.send('state')).me.id, guest.me.id)
  assert.equal((await b.send('account/login', account)).current.id, stored.current.id)
  assert.notEqual(a.cookie(), b.cookie())
  const key = b.cookie()
  await b.send('account/logout', {})
  assert.equal((await b.send('state')).current.id, guest.current.id)
  await b.send('state?room=' + created.current.id, undefined, { status: 403 })
  assert.equal((await b.send('state', undefined, { cookie: key })).identity?.kind, 'guest')
  await service.stop()
  service = await startTestServer(path)
  assert.equal((await a.send('state')).me.id, preview.me.id)
  const inspect = new DatabaseSync(path)
  try {
    const record = inspect.prepare('SELECT * FROM logins').get()
    assert.equal(record?.name, 'user_a1')
    assert.equal(typeof record?.verifier, 'string')
    assert.ok(!JSON.stringify(record).includes(account.password))
    assert.ok(
      !JSON.stringify(inspect.prepare('SELECT * FROM visits').all()).includes(a.cookie().split('=')[1]),
    )
    inspect.prepare('UPDATE visits SET expires=0 WHERE owner=?').run(preview.me.id)
    assert.equal((await a.send('state')).identity?.kind, 'guest')
    assert.equal((await a.send('account/login', account)).current.id, created.current.id)
  } finally {
    inspect.close()
  }
})
test('only organizer adds manual diners, within area, one diner per name, no proxy voting', async (t) => {
  const service = await startTestServer()
  t.after(service.stop)
  const host = browser(() => service.base),
    guest = browser(() => service.base)
  await host.send('state')
  const { current } = await host.send('rooms', { prefs, member: member(1) })
  const route = 'rooms/' + current.id + '/action'
  await guest.send('invite?code=' + current.invite)
  await guest.send('join', {
    invite: current.invite,
    profile: { name: '河流', avatar: 4 },
    member: member(2),
  })
  const extra = { type: 'companion', profile: { name: '小李', avatar: 8 }, member: member(0) }
  await guest.send(route, extra, { status: 403 })
  await host.send(
    route,
    { ...extra, member: { ...extra.member, start: { ...cities[1].center, name: '外地' } } },
    { status: 400 },
  )
  const result = await host.send(route, extra)
  const third = result.current.members.find((m) => m.companion)!
  assert.ok(third.sample)
  assert.equal(result.current.members.length, 3)
  assert.deepEqual(result.current.votes, {})
  await host.send(route, extra, { status: 400 })
  await guest.send(route, { type: 'start', target: third.id, member: member(4) }, { status: 403 })
  await host.send(route, { type: 'start', target: third.id, member: member(4) })
  await host.send(route, { type: 'edit', patch: { city: '杭州' } }, { status: 400 })
  await host.send(route, { type: 'remove', memberId: third.id })
  await host.send('device/share', { room: current.id, enabled: true }, { status: 403 })
  const close = 'rooms/' + current.id + '/disband'
  const r = (await host.send('state')).current
  await guest.send(close, { revision: r.revision }, { status: 403 })
  await host.send(close, { revision: r.revision - 1 }, { status: 409 })
  const remaining = await host.send(close, { revision: r.revision })
  assert.notEqual(remaining.current.id, r.id)
  assert.ok(!remaining.rooms.some((item) => item.id === r.id))
  await guest.send('state?room=' + current.id, undefined, { status: 403 })
  await guest.send('invite?code=' + current.invite, undefined, { status: 404 })
})
test('GPS sample selection preserves locality, rounds coordinates and labels reported uncertainty', () => {
  const point = { latitude: 31.23871, longitude: 121.45674, accuracy: 5, time: Date.now() }
  const result = interpretFix('上海', point)
  assert.deepEqual(result.place, { name: '南京西路附近', lng: 121.457, lat: 31.239 })
  assert.match(result.notice, /5 米/)
  assert.match(interpretFix('上海', { ...point, accuracy: 880 }).notice, /范围较大/)
  for (const city of cities) {
    const fix = interpretFix(city.name, { ...point, latitude: city.center.lat, longitude: city.center.lng })
    assert.ok(fix.place.name)
  }
})
test('GPS rejects stale, out of town, malformed or unreliable samples without a silent fallback', () => {
  const now = Date.now()
  const p = { latitude: 31.23871, longitude: 121.45674, accuracy: 5, time: now }
  const attempt = (data: Partial<typeof p>) => () => interpretFix('上海', { ...p, ...data }, now)
  for (const change of [
    { latitude: NaN },
    { longitude: Infinity },
    { accuracy: -1 },
    { time: NaN },
    { latitude: 96 },
    { longitude: 197 },
  ])
    assert.throws(attempt(change), /无效/)
  assert.deepEqual(attempt({ time: now * 1000 })().place, attempt({ time: now })().place)
  assert.throws(attempt({ time: (now - 120001) * 1000 }), /旧位置/)
  assert.throws(attempt({ time: now - 120001 }), /旧位置/)
  assert.throws(attempt({ time: now + 60001 }), /旧位置/)
  assert.throws(attempt({ accuracy: 1600 }), /误差/)
  assert.throws(attempt({ longitude: 116.407, latitude: 39.904 }), /北京/)
})
