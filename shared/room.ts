import type { User, Room, Message, RoomInfo, Member, Preferences } from './domain'
export function id(bytes = 12) {
  const values = crypto.getRandomValues(new Uint8Array(bytes))
  return btoa(String.fromCharCode(...values))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}
export const asUser = ({ id, name, avatar }: User): User => ({ id, name, avatar })
export function info(r: Room): RoomInfo {
  return {
    id: r.id,
    title: r.title,
    date: r.date,
    time: r.time,
    city: r.city,
    demo: r.demo,
    host: r.host,
    count: r.members.length,
    avatars: r.members.map((m) => m.avatar),
    final: r.final?.name,
  }
}
export function buildRoom(u: User, prefs: Preferences, members: Member[], demo = false) {
  const room: Room = {
    ...prefs,
    id: id(),
    invite: id(18),
    host: u.id,
    created: Date.now(),
    demo,
    members,
    votes: {},
    extra: [],
    reviews: [],
    revision: 0,
    messages: [],
  }
  if (demo) {
    room.votes = { 'demo-hotpot': ['demo-lu', 'demo-tan'], 'demo-grill': ['demo-tan'] }
    room.messages = [
      { id: id(), from: 'demo-lu', text: prefs.time + ' 见？我从陆家嘴出发。', time: Date.now() - 360000 },
      { id: id(), from: 'demo-tan', text: '好呀，火锅和烤肉我都可以！', time: Date.now() - 300000 },
    ]
  }
  return room
}
export function message(room: Room, from: string, text: string, system = false) {
  const m: Message = { id: id(), from, text, system, time: Date.now() }
  room.messages.push(m)
}
