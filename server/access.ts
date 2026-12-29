import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { db, getUser, id, newUser, type Account } from './store'
import type { Request, Response } from 'express'
import { fail } from './errors'

const HOUR = 3600000
const duration = 30 * 24 * HOUR
const guestTTL = 180 * 24 * HOUR
const accountId = (raw: string) => createHash('sha256').update(raw).digest('hex')
export type Identity = { kind: 'guest' | 'lan' | 'local' | 'heliu' | 'device'; login?: string }
const loginSchema = z.object({
  login: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]{3,29}$/),
  password: z
    .string()
    .min(10)
    .max(128)
    .refine((v) => v.trim().length >= 10),
})
db.exec(`
  CREATE TABLE IF NOT EXISTS logins (
    name TEXT PRIMARY KEY NOT NULL, owner TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, verifier TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS visits (
    digest TEXT PRIMARY KEY NOT NULL, owner TEXT NOT NULL, expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS session_owner ON visits(owner);
  CREATE TABLE IF NOT EXISTS guest_return (visit TEXT PRIMARY KEY NOT NULL, owner TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS links (member TEXT PRIMARY KEY NOT NULL, owner TEXT NOT NULL UNIQUE);
`)
const identityQuery = db.prepare('SELECT name FROM logins WHERE owner=?')
const findVisit = db.prepare('SELECT owner FROM visits WHERE digest=? AND expires>?')
const addVisit = db.prepare('INSERT INTO visits (digest,owner,expires) VALUES (?,?,?)')
const removeVisit = db.prepare('DELETE FROM visits WHERE digest=?')
const removeLegacy = db.prepare('UPDATE accounts SET session=? WHERE session=?')
const hasAccount = db.prepare('SELECT owner,salt,verifier FROM logins WHERE name=?')
const addAccount = db.prepare('INSERT OR IGNORE INTO logins VALUES (?,?,?,?)')
export function managedMember(heliuId: string, blank: boolean): Account {
  // Link only an opaque Heliu account id. Never copy a phone number, email or site cookie.
  const key = accountId('heliu-fandadao:' + heliuId)
  const linked = db.prepare('SELECT owner FROM links WHERE member=?').get(key)
  const existing = linked && getUser(String(linked.owner))
  if (existing) return existing
  const user = newUser(blank).user
  db.prepare('INSERT INTO links VALUES (?,?)').run(key, user.id)
  return user
}
const cookieName = () => (process.env.DINE_HOME ? 'fdz_desktop' : 'fdz')
export function cookie(req: Request) {
  const raw = req
    .get('cookie')
    ?.match(new RegExp('(?:^|;\\s*)' + cookieName() + '=([A-Za-z0-9_-]{43})(?:;|$)'))?.[1]
  return raw ?? ''
}
export function hasTLS(req: Request) {
  return req.secure || !!process.env.PUBLIC_URL?.startsWith('https://')
}
export function allowsLogin(req: Request) {
  return (
    hasTLS(req) ||
    (['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') &&
      ['localhost', '127.0.0.1', '[::1]'].includes(req.hostname))
  )
}
function options(req: Request) {
  return { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: hasTLS(req) }
}
export function identify(user: Account, req: Request): Identity {
  const found = identityQuery.get(user.id)
  return found ? { kind: 'local', login: String(found.name) } : { kind: allowsLogin(req) ? 'guest' : 'lan' }
}
export function findAccount(req: Request) {
  const token = cookie(req)
  if (!token) return
  const found = findVisit.get(accountId(token), Date.now())
  if (found) return getUser(String(found.owner))
  // The original single-device version kept one token per browser. Upgrade the first time it returns.
  const old = db
    .prepare("SELECT id FROM accounts WHERE session=? AND session NOT LIKE 'disabled:%'")
    .get(token)
  if (!old) return
  const user = getUser(String(old.id))
  if (!user || identityQuery.get(user.id)) return
  removeLegacy.run('disabled:' + id(24), token)
  addVisit.run(accountId(token), user.id, Date.now() + guestTTL)
  return user
}
export function closeAccess(req: Request, res: Response) {
  const token = cookie(req)
  if (token) {
    const digest = accountId(token)
    const prior = db.prepare('SELECT owner FROM guest_return WHERE visit=?').get(digest)
    removeVisit.run(digest)
    db.prepare('DELETE FROM guest_return WHERE visit=?').run(digest)
    if (prior && !identityQuery.get(prior.owner)) {
      const guest = getUser(String(prior.owner))
      if (guest) {
        setVisit(req, res, guest, true)
        return
      }
    }
  }
  res.clearCookie(cookieName(), options(req))
}
export function setVisit(req: Request, res: Response, user: Account, guest = false) {
  const token = id(32)
  if (cookie(req)) removeVisit.run(accountId(cookie(req)))
  const maxAge = guest ? guestTTL : duration
  const now = Date.now()
  db.prepare('DELETE FROM visits WHERE expires<=?').run(now)
  addVisit.run(accountId(token), user.id, now + maxAge)
  db.prepare(
    'DELETE FROM visits WHERE owner=? AND digest NOT IN (SELECT digest FROM visits WHERE owner=? ORDER BY expires DESC,rowid DESC LIMIT 12)',
  ).run(user.id, user.id)
  db.prepare('DELETE FROM guest_return WHERE visit NOT IN (SELECT digest FROM visits)').run()
  res.cookie(cookieName(), token, { ...options(req), maxAge })
  return accountId(token)
}
const dummySalt = randomBytes(16).toString('base64')
let inFlight = 0
async function derive(password: string, salt: string) {
  if (inFlight >= 2) fail('同时登录的人有点多，请稍后重试', 429)
  inFlight++
  try {
    return await new Promise<Buffer>((resolve, reject) =>
      scrypt(
        password,
        Buffer.from(salt, 'base64'),
        32,
        { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
        (e, key) => (e ? reject(e) : resolve(key)),
      ),
    )
  } finally {
    inFlight--
  }
}
export async function authenticate(req: Request, res: Response, user: Account, create: boolean) {
  if (res.locals.heliu || !allowsLogin(req)) fail('请在本机或加密连接中操作账号', 403)
  const { login, password } = loginSchema.parse(req.body)
  if (identityQuery.get(user.id)) fail('请先退出当前账号', 409)
  const before = hasAccount.get(login)
  const salt = create ? randomBytes(16).toString('base64') : String(before?.salt ?? dummySalt)
  const key = await derive(password, salt)
  if (findAccount(req)?.id !== user.id) fail('登录状态已变化，请重试', 409)
  if (create) {
    const changes = addAccount.run(login, user.id, salt, key.toString('base64')).changes
    if (!changes) fail('该账号已注册，请登录或换个名字', 409)
    db.prepare('DELETE FROM visits WHERE owner=?').run(user.id)
    setVisit(req, res, user)
    return user
  }
  const valid = timingSafeEqual(
    key,
    before ? Buffer.from(String(before.verifier), 'base64') : Buffer.alloc(32),
  )
  const existing = valid && before && getUser(String(before.owner))
  if (!existing) fail('账号或密码不正确', 401)
  const current = setVisit(req, res, existing)
  db.prepare('INSERT INTO guest_return VALUES (?,?)').run(current, user.id)
  return existing
}
