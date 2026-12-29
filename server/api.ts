import { Router, type Request, type Response, type NextFunction } from 'express'
import { localNetwork } from './network'
import { ZodError } from 'zod'
import type { Room, State, Invitation, Restaurant } from '../shared/domain'
import { meetingFor } from './routes'
import {
  asUser,
  findInvite,
  getRoom,
  removeRoom,
  info,
  listRooms,
  makeDemo,
  message,
  newRoom,
  newUser,
  openRoom,
  saveAccount,
  updateRoom,
  type Account,
} from './store'
import { localPlaces, nearbyFood } from './locations'
import { execute, validStart, validatePrefs } from './operations'
import { fail, PublicError } from './errors'
import { identify, authenticate, closeAccess, findAccount, managedMember, setVisit } from './access'
import { hasAmap, searchAmap, restaurantsAmap } from './providers'
import { currentPlan, forgetPlan } from './recommend'
import * as schema from './validate'

function roomFor(roomId: string, u: Account) {
  const r = getRoom(roomId)
  if (!r || !r.members.some((m) => m.id === u.id)) fail('你暂时无法访问这个饭局', 403)
  return r
}
function publicBase(req: Request) {
  if (req.app.locals.dineCloud) return 'https://heliuai.com/fandadao/'
  if (process.env.SHARED_LAN_URL) return process.env.SHARED_LAN_URL
  if (process.env.PUBLIC_URL?.startsWith('http')) return process.env.PUBLIC_URL.replace(/\/$/, '')
  const host = req.hostname
  if ((host === 'localhost' || host === '127.0.0.1') && process.env.HOST === '0.0.0.0') {
    const lan = localNetwork()
    if (lan) return 'http://' + lan.address + ':' + req.socket.localPort
  }
  return ''
}
function state(req: Request, u: Account, room?: Room): State {
  let rooms = listRooms(u.id)
  if (!rooms.length) rooms = [makeDemo(u)]
  const current = room ?? rooms.find((r) => r.id === u.current) ?? rooms[0]
  return {
    me: asUser(u),
    desktop: req.app.locals.desktop
      ? { available: req.app.locals.desktop.available, sharing: req.app.locals.desktop.enabled() }
      : undefined,
    identity: req.app.locals.dineCloud ? { kind: 'heliu' } : identify(u, req),
    current,
    rooms: rooms.map(info),
    favorites: u.favorites,
    inviteBase: publicBase(req),
    amap: hasAmap(),
  }
}

const listeners = new Map<string, Set<Response>>()
function signal(room: Room, skip?: string) {
  for (const m of room.members) {
    if (m.sample || m.id === skip) continue
    for (const res of listeners.get(m.id) ?? [])
      res.write('data: ' + JSON.stringify({ id: room.id, revision: room.revision }) + '\n\n')
  }
}
function syncProfile(u: Account, profile: { name: string; avatar: number }) {
  if (u.name === profile.name && u.avatar === profile.avatar) return
  Object.assign(u, profile)
  saveAccount(u)
  for (const r of listRooms(u.id)) {
    const member = r.members.find((m) => m.id === u.id)
    if (member) Object.assign(member, profile)
    updateRoom(r)
    signal(r)
  }
}
const rate = new Map<string, { count: number; until: number }>()
function limit(k: string, max: number) {
  const now = Date.now()
  let value = rate.get(k)
  if (!value || value.until <= now) {
    value = { count: 0, until: now + 60000 }
    rate.set(k, value)
  }
  if (++value.count > max) fail('操作太频繁，请稍后再试', 429)
  if (rate.size > 2000) for (const [key, v] of rate) if (v.until < now) rate.delete(key)
}
const router = Router()
router.use(async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') {
    const origin = req.get('Origin')
    // Older Heliu Nginx workers forward Accept and Origin but strip custom
    // headers. Require the app's media type AND an exact origin in that case.
    const sameSitePortal =
      req.app.locals.dineCloud &&
      req.secure &&
      origin === 'https://' + req.get('Host') &&
      req.get('Accept') === 'application/vnd.heliu.fandadao+json'
    if (!req.is('application/json') || (req.get('X-Fandazi') !== '1' && !sameSitePortal))
      fail('无效请求', 403)
    if (
      req.get('Sec-Fetch-Site') === 'cross-site' ||
      (origin &&
        origin !== req.protocol + '://' + req.get('Host') &&
        !(req.app.locals.dineCloud && origin === 'https://heliuai.com'))
    )
      fail('禁止跨站操作', 403)
  }
  limit('api:' + req.ip, 500)
  const cloud = req.app.locals.dineCloud
  if (cloud) {
    const account = await cloud.account(req)
    if (!account) return void res.status(401).json({ error: '请先登录合流', needsHeliu: true })
    res.locals.heliu = true
    res.locals.user = managedMember(account, req.path === '/invite')
    next()
    return
  }
  let user = findAccount(req)
  if (!user) {
    if (req.method !== 'GET' || !['/state', '/invite'].includes(req.path))
      fail('访问已过期，请刷新重试', 401)
    limit('new:' + req.ip, 40)
    user = newUser(req.path === '/invite').user
    setVisit(req, res, user, true)
  }
  res.locals.user = user
  next()
})
const userOf = (res: Response): Account => res.locals.user
for (const action of ['register', 'login'] as const) {
  router.post('/account/' + action, async (req, res) => {
    limit('access:' + req.ip, 12)
    const u = userOf(res)
    const who = await authenticate(req, res, u, action === 'register')
    for (const conn of listeners.get(u.id) ?? []) conn.end()
    res.json(state(req, who))
  })
}
router.post('/account/logout', (req, res) => {
  if (res.locals.heliu) fail('请从合流账号页退出', 403)
  closeAccess(req, res)
  for (const conn of listeners.get(userOf(res).id) ?? []) conn.end()
  res.json({ ok: true })
})
router.post('/device/share', async (req, res) => {
  const desktop = req.app.locals.desktop
  if (!desktop) fail('仅桌面主机可管理同一 Wi-Fi 邀请', 403)
  if (
    typeof req.body?.enabled !== 'boolean' ||
    typeof req.body.room !== 'string' ||
    req.body.room.length > 64
  )
    fail('请确认共享操作')
  roomFor(req.body.room, userOf(res))
  await desktop.set(req.body.enabled)
  res.json(state(req, userOf(res), roomFor(req.body.room, userOf(res))))
})
router.get('/device/online', async (req, res) => {
  if (!req.app.locals.desktop) fail('仅桌面主机可用', 403)
  limit('online:' + req.ip, 12)
  try {
    const r = await fetch('https://heliuai.com/fandadao/health.json', {
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    })
    if (!r.ok) throw Error()
    const info = (await r.json()) as { app?: string; identity?: string }
    if (info.app !== 'fandadao' || info.identity !== 'heliu') throw Error()
    res.json({ app: 'fandadao' })
  } catch {
    fail('暂时连不上合流饭局服务', 503)
  }
})
router.post('/device/beat', (req, res) => {
  const desktop = req.app.locals.desktop
  if (!desktop) fail('仅桌面主机可用', 403)
  desktop.beat(userOf(res).id)
  res.json({ ok: true })
})
router.get('/state', (req, res) => {
  const u = userOf(res)
  const r = typeof req.query.room === 'string' ? roomFor(req.query.room, u) : undefined
  res.json(state(req, u, r))
})
router.get('/events', (_req, res) => {
  const uid = userOf(res).id
  if ((listeners.get(uid)?.size ?? 0) >= 16) fail('已打开过多饭局窗口', 429)
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'X-Accel-Buffering': 'no',
    Connection: 'keep-alive',
  })
  res.write('retry: 2500\n\n')
  if (!listeners.has(uid)) listeners.set(uid, new Set())
  const clients = listeners.get(uid)!
  clients.add(res)
  const beat = setInterval(() => res.write(': keepalive\n\n'), 20000)
  const renewal = setTimeout(() => res.end(), 5 * 60_000)
  res.once('close', () => {
    clearTimeout(renewal)
    clearInterval(beat)
    clients.delete(res)
    if (!clients.size) listeners.delete(uid)
  })
})
function previewInvite(req: Request, res: Response) {
  const u = userOf(res)
  const code = req.method === 'POST' ? req.body?.code : req.query.code
  const r = typeof code === 'string' && /^[A-Za-z0-9_-]{24}$/.test(code) ? findInvite(code) : undefined
  if (!r) fail('邀请已失效，请让发起人重新分享链接', 404)
  const preview: Invitation = {
    ...info(r),
    hostName: r.members.find((m) => m.id === r.host)!.name,
    high: r.high,
    low: r.low,
  }
  res.json({ preview, me: asUser(u), joined: r.members.some((m) => m.id === u.id) })
}
router.get('/invite', previewInvite)
router.post('/invite', previewInvite)
router.post('/join', (req, res) => {
  const u = userOf(res)
  const { invite, profile, member } = schema.join.parse(req.body)
  const r = findInvite(invite)
  if (!r) fail('邀请已失效', 404)
  if (!r.members.some((m) => m.id === u.id)) {
    if (r.members.length >= 12) fail('饭局人数已满，最多 12 人')
    validStart(r.city, member.start)
    syncProfile(u, profile)
    r.members.push({ ...asUser(u), ...member })
    message(r, u.id, u.name + ' 加入了饭局', true)
    updateRoom(r)
    signal(r)
  }
  openRoom(u, r)
  res.json(state(req, u, r))
})
router.post('/rooms', (req, res) => {
  const u = userOf(res),
    { prefs, profile, member } = schema.create.parse(req.body)
  validatePrefs(prefs)
  validStart(prefs.city, member.start)
  if (profile) syncProfile(u, profile)
  const r = newRoom(u, prefs, [{ ...asUser(u), ...member }])
  res.json(state(req, u, r))
  signal(r)
})
router.post('/profile', (req, res) => {
  const u = userOf(res)
  const profile = schema.profile.parse(req.body)
  const id = req.body.room
  if (id !== undefined) {
    if (typeof id !== 'string') fail('请指定饭局')
    roomFor(id, u)
  }
  syncProfile(u, profile)
  res.json(state(req, u, id ? roomFor(id, u) : undefined))
})
router.post('/favorite', (req, res) => {
  const u = userOf(res),
    { restaurant, enabled } = schema.favorite.parse(req.body)
  u.favorites = u.favorites.filter((r) => r.id !== restaurant.id)
  if (enabled) u.favorites.unshift(restaurant)
  u.favorites = u.favorites.slice(0, 200)
  saveAccount(u)
  res.json({ favorites: u.favorites })
})
async function searchPlaces(req: Request, res: Response) {
  const { city, q } = schema.search.parse(req.method === 'GET' ? req.query : req.body)
  const local = localPlaces(city, q)
  if (hasAmap() && q) {
    limit('places:' + userOf(res).id, 50)
    const fresh = await searchAmap(city, q).catch(() => [])
    res.json([...fresh, ...local.filter((l) => !fresh.some((f) => f.name === l.name))].slice(0, 12))
  } else res.json(local)
}
router.get('/places', searchPlaces)
router.post('/places', searchPlaces)
async function searchFood(req: Request<{ id: string }>, res: Response) {
  const u = userOf(res),
    room = roomFor(req.params.id, u)
  const q = schema.search.parse({ city: room.city, q: req.method === 'GET' ? req.query.q : req.body?.q }).q
  const center = meetingFor(room)
  let list: Restaurant[] = []
  if (hasAmap()) {
    limit('food:' + u.id, 30)
    list = await restaurantsAmap(room.city, center, q, 20000).catch(() => [])
  }
  roomFor(req.params.id, u)
  res.json((list.length ? list : nearbyFood(room.city, center, q)).slice(0, 18))
}
router.get('/rooms/:id/food', searchFood)
router.post('/rooms/:id/food', searchFood)
router.get('/rooms/:id/plan', async (req, res) => {
  const u = userOf(res),
    room = roomFor(req.params.id, u)
  limit('plan:' + u.id, 50)
  const plan = await currentPlan(room, req.query.refresh === '1')
  roomFor(req.params.id, u)
  res.json(plan)
})
router.post('/rooms/:id/open', (req, res) => {
  const u = userOf(res),
    r = roomFor(req.params.id, u)
  openRoom(u, r)
  res.json(state(req, u, r))
})
router.post('/rooms/:id/disband', (req, res) => {
  const user = userOf(res)
  const room = roomFor(req.params.id, user)
  if (room.host !== user.id) fail('只有发起人可以解散饭局', 403)
  if (req.body?.revision !== room.revision) fail('饭局已更新，请重新确认', 409)
  removeRoom(room.id)
  forgetPlan(room.id)
  const next = state(req, user)
  openRoom(user, next.current)
  for (const member of room.members) {
    if (member.sample) continue
    for (const other of listeners.get(member.id) ?? [])
      other.write('data: ' + JSON.stringify({ id: room.id, removed: true }) + '\n\n')
  }
  res.json(next)
})
router.post('/rooms/:id/action', async (req, res) => {
  const u = userOf(res),
    act = schema.action.parse(req.body)
  const fresh = () => roomFor(req.params.id, u)
  await execute(fresh(), u, act, fresh, (r, removed) => {
    updateRoom(r)
    signal(r)
    if (removed)
      for (const other of listeners.get(removed) ?? [])
        other.write('data: ' + JSON.stringify({ id: r.id, removed: true }) + '\n\n')
    res.json(state(req, u, removed === u.id ? undefined : r))
  })
})
router.use((_req, res) => {
  res.status(404).json({ error: '未知请求' })
})
export function handleError(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof PublicError) return void res.status(error.code).json({ error: error.message })
  if (error instanceof ZodError || error instanceof SyntaxError)
    return void res.status(400).json({ error: '请检查填写的内容' })
  console.error(error instanceof Error ? error.name : '请求错误')
  if (res.headersSent) {
    res.end()
    return
  }
  const status = typeof error === 'object' && error && 'status' in error ? Number(error.status) : 0
  if ([400, 413, 415].includes(status))
    return void res.status(status).json({ error: '请检查数据大小和格式' })
  res.status(500).json({ error: '服务暂时不可用，请重试' })
}
export default router
