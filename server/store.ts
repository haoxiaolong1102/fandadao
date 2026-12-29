import { asUser, buildRoom, id } from '../shared/room'
export { asUser, id, info, message } from '../shared/room'
import { DatabaseSync } from 'node:sqlite'
import { dirname } from 'node:path'
import { mkdirSync } from 'node:fs'
import type { User, Room, Restaurant, Preferences, Member } from '../shared/domain'
import { defaultPrefs, sampleGroup } from './demo'

export type Account = User & { current: string; favorites: Restaurant[] }
const file = process.env.DINE_DB_PATH || process.env.DB_PATH || '.data/fandazi.sqlite'
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
export const db = new DatabaseSync(file)
db.exec(`PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, session TEXT UNIQUE NOT NULL, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, invite TEXT UNIQUE NOT NULL, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memberships(user_id TEXT,room_id TEXT, PRIMARY KEY(user_id,room_id));
CREATE INDEX IF NOT EXISTS rooms_idx ON memberships(room_id);`)
function parseRow<T>(row?: Record<string, unknown>): T | undefined {
  return row && (JSON.parse(String(row.body)) as T)
}
export function getUser(token: string) {
  return parseRow<Account>(db.prepare('SELECT body FROM accounts WHERE id=?').get(token))
}
export function saveAccount(user: Account) {
  db.prepare('UPDATE accounts SET body=? WHERE id=?').run(JSON.stringify(user), user.id)
}
export function newUser(noRoom = false) {
  const token = 'disabled:' + id(24)
  const user: Account = {
    id: id(),
    name: noRoom ? '新饭友' : '小满',
    avatar: noRoom ? 12 : 9,
    current: '',
    favorites: [],
  }
  db.prepare('INSERT INTO accounts VALUES(?,?,?)').run(user.id, token, JSON.stringify(user))
  if (!noRoom) makeDemo(user)
  return { user }
}
export function getRoom(roomId: string) {
  return parseRow<Room>(db.prepare('SELECT body FROM rooms WHERE id=?').get(roomId))
}
export function findInvite(invite: string) {
  return parseRow<Room>(db.prepare('SELECT body FROM rooms WHERE invite=?').get(invite))
}
export function updateRoom(room: Room) {
  room.revision++
  room.messages = room.messages.slice(-120)
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare(
      `INSERT INTO rooms(id,invite,body) VALUES(?,?,?)
      ON CONFLICT(id) DO UPDATE SET invite=excluded.invite, body=excluded.body`,
    ).run(room.id, room.invite, JSON.stringify(room))
    db.prepare('DELETE FROM memberships WHERE room_id=?').run(room.id)
    for (const m of room.members)
      if (!m.sample) db.prepare('INSERT INTO memberships VALUES(?,?)').run(m.id, room.id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
export function listRooms(userId: string): Room[] {
  const rows = db
    .prepare(
      'SELECT r.body FROM rooms r INNER JOIN memberships m ON r.id=m.room_id WHERE m.user_id=? ORDER BY r.rowid DESC',
    )
    .all(userId)
  return rows.map((r) => parseRow<Room>(r)!)
}
export function openRoom(user: Account, r: Room) {
  if (user.current !== r.id) {
    user.current = r.id
    saveAccount(user)
  }
}
export function newRoom(u: Account, prefs: Preferences, members: Member[], demo = false) {
  const room = buildRoom(u, prefs, members, demo)
  updateRoom(room)
  openRoom(u, room)
  return room
}
export function makeDemo(user: Account) {
  return newRoom(user, defaultPrefs(), sampleGroup(asUser(user), '上海'), true)
}

export function removeRoom(roomId: string) {
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare('DELETE FROM memberships WHERE room_id=?').run(roomId)
    db.prepare('DELETE FROM rooms WHERE id=?').run(roomId)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
