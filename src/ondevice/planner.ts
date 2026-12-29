import type { Room, State, User, Restaurant } from '../../shared/domain'
import { buildRoom, id, info } from '../../shared/room'
import { defaultPrefs, sampleGroup } from '../../server/demo'
import { execute, validStart, validatePrefs } from '../../server/operations'
import { currentPlan, forgetPlan } from '../../server/recommend'
import { localPlaces, nearbyFood } from '../../server/locations'
import { meetingFor } from '../../server/routes'
import * as schema from '../../server/validate'
import { ready } from './source'

// A separate device notebook. No tokens, online rooms or other people's
// account data are copied into the offline cache or this database.
type Book = { me: User; rooms: Room[]; current: string; favorites: Restaurant[]; version: number }
const storage = 'fandadao-device-v1'
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(storage, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('plans')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(Error('无法打开本机存储，请检查设备的存储空间和隐私设置'))
  })
}
async function load(): Promise<Book | undefined> {
  const db = await database()
  try {
    return await new Promise<Book | undefined>((resolve, reject) => {
      const request = db.transaction('plans', 'readonly').objectStore('plans').get('book')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(Error('本机数据读取失败'))
    })
  } finally {
    db.close()
  }
}
async function persist(book: Book, remove = false) {
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('plans', 'readwrite')
      const table = tx.objectStore('plans')
      const prev = table.get('book')
      let conflict = false
      prev.onsuccess = () => {
        if ((prev.result?.version || 0) !== book.version) {
          conflict = true
          tx.abort()
          return
        }
        if (remove) table.delete('book')
        else table.put({ ...book, version: book.version + 1 }, 'book')
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(Error(conflict ? '另一窗口已修改饭局，请重试' : '本机空间不足，保存失败'))
    })
  } finally {
    db.close()
  }
}
function init(): Book {
  const me = { id: id(), name: '小满', avatar: 9 }
  const room = buildRoom(me, defaultPrefs(), sampleGroup(me, '上海'), true)
  return { me, rooms: [room], current: room.id, favorites: [], version: 0 }
}
function snapshot(book: Book, current: Room): State {
  return {
    me: book.me,
    identity: { kind: 'device' },
    rooms: book.rooms.map(info),
    current,
    favorites: book.favorites,
    inviteBase: '',
    amap: false,
  }
}
async function handle(path: string, body?: unknown) {
  const url = new URL(path, 'https://local.invalid')
  const good = await load()
  const book = good ?? init()
  const { me, rooms } = book
  const segments = url.pathname.split('/')
  const key = segments[1] === 'rooms' ? segments[2] : url.searchParams.get('room')
  let room = rooms.find((r) => r.id === (key || book.current))
  if (!room) throw Error('找不到本机饭局，请重新打开')
  const rename = (profile: { name: string; avatar: number }) => {
    if (me.name === profile.name && me.avatar === profile.avatar) return
    Object.assign(me, profile)
    for (const r of rooms) {
      Object.assign(
        r.members.find((m) => m.id === me.id)!,
        profile,
      )
      r.revision++
    }
  }
  if (path.startsWith('/state')) {
    if (!good) await persist(book)
    return snapshot(book, room)
  }
  if (path.startsWith('/places?')) {
    const { city, q } = schema.search.parse(Object.fromEntries(url.searchParams))
    await ready(city)
    return localPlaces(city, q)
  }
  if (path === '/rooms') {
    const input = schema.create.parse(body)
    validatePrefs(input.prefs)
    validStart(input.prefs.city, input.member.start)
    if (input.profile) rename(input.profile)
    room = buildRoom(me, input.prefs, [{ ...me, ...input.member }])
    rooms.unshift(room)
    book.current = room.id
  } else if (path === '/profile') {
    rename(schema.profile.parse(body))
  } else if (path === '/favorite') {
    const { restaurant, enabled } = schema.favorite.parse(body)
    book.favorites = book.favorites.filter((i) => i.id !== restaurant.id)
    if (enabled) book.favorites.unshift(restaurant)
    book.favorites = book.favorites.slice(0, 200)
    await persist(book)
    return { favorites: book.favorites }
  } else if (path === '/device/clear') {
    for (const r of rooms) forgetPlan(r.id)
    await persist(book, true)
    return { ok: true }
  } else if (segments[1] === 'rooms') {
    switch (segments[3]) {
      case 'plan':
        await ready(room.city)
        return currentPlan(room, url.searchParams.get('refresh') === '1')
      case 'food': {
        await ready(room.city)
        const { q } = schema.search.parse({ city: room.city, q: url.searchParams.get('q') || '' })
        return nearbyFood(room.city, meetingFor(room), q).slice(0, 18)
      }
      case 'open':
        book.current = room.id
        break
      case 'disband': {
        if (room.host !== me.id || (body as { revision?: number })?.revision !== room.revision)
          throw Error('饭局已更新，请重新确认')
        rooms.splice(rooms.indexOf(room), 1)
        forgetPlan(room.id)
        if (!rooms.length) rooms.push(buildRoom(me, defaultPrefs(), sampleGroup(me, '上海'), true))
        room = rooms[0]
        book.current = room.id
        break
      }
      case 'action': {
        const act = schema.action.parse(body)
        if (act.type === 'leave' || act.type === 'rotate') throw Error('请在联网饭局中操作')
        await ready(room.city)
        const r = room
        await execute(
          r,
          me,
          act,
          () => r,
          (updated) => {
            updated.revision++
            updated.messages = updated.messages.slice(-120)
          },
        )
        break
      }
      default:
        throw Error('未识别的操作')
    }
  } else throw Error('请联网后通过邀请链接加入')
  await persist(book)
  return snapshot(book, room)
}
let tail: Promise<unknown> = Promise.resolve()
export function onDevice<T>(path: string, body?: unknown): Promise<T> {
  const run = tail.then(() => handle(path, body))
  tail = run.catch(() => {})
  return run as Promise<T>
}
