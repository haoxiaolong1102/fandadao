import type { Room, User, Preferences, Point } from '../shared/domain'
import { getPlanKey } from '../shared/domain'
import { cityByName } from '../shared/cities'
import { distance } from '../shared/geo'
import { asUser, id, message } from '../shared/room'
import { fail } from './errors'
import { sampleGroup } from './demo'
import { currentPlan } from './recommend'
import type { z } from 'zod'
import type { action } from './validate'

function assertOrganizer(room: Room, u: User) {
  if (room.host !== u.id) fail('仅发起人可以进行此操作', 403)
}
export function validatePrefs(p: Preferences) {
  if (p.high && p.low > p.high) fail('预算下限不能高于上限')
}
export function validStart(city: string, p: Point) {
  if (distance(cityByName(city).center, p) > 110) fail('这个位置离饭局城市太远，请改选同城出发点')
}

// Keep the re-read and commit in one synchronous turn after a plan resolves.
export async function execute(
  r: Room,
  u: User,
  act: z.output<typeof action>,
  fresh: () => Room,
  commit: (result: Room, removed?: string) => void,
) {
  if (r.final && ['edit', 'vote', 'add', 'companion'].includes(act.type))
    fail('饭局已定店，请先重新开放投票', 409)
  let removed: string | undefined
  switch (act.type) {
    case 'edit': {
      assertOrganizer(r, u)
      if (act.revision !== undefined && r.revision !== act.revision) fail('饭局有新变化，请重试', 409)
      if (act.patch.city && act.patch.city !== r.city) {
        if (r.members.some((m) => (!m.sample || m.companion) && m.id !== u.id))
          fail('有好友参与的饭局需要新建才能更换城市')
        const city = act.patch.city
        r.members = r.demo
          ? sampleGroup(asUser(u), city)
          : [{ ...r.members[0], start: cityByName(city).center }]
        r.extra = []
        r.votes = {}
        r.messages = []
        r.reviews = []
      }
      Object.assign(r, act.patch)
      validatePrefs(r)
      break
    }
    case 'start': {
      const m = r.members.find((m) => m.id === act.target)
      if (!m || (m.id !== u.id && !(m.sample && u.id === r.host))) fail('只能设置自己的出发点', 403)
      validStart(r.city, act.member.start)
      Object.assign(m, act.member)
      break
    }
    case 'companion': {
      assertOrganizer(r, u)
      if (r.members.length >= 12) fail('饭局人数已满，最多 12 人')
      validStart(r.city, act.member.start)
      if (r.members.some((m) => m.name === act.profile.name)) fail('已有人使用这个昵称')
      r.members.push({ id: id(), ...act.profile, ...act.member, sample: true, companion: true })
      message(r, u.id, '已代填' + act.profile.name + '的出发点', true)
      break
    }
    case 'message':
      message(r, u.id, act.text)
      break
    case 'review':
    case 'final':
    case 'vote': {
      if (act.type === 'final') assertOrganizer(r, u)
      if (act.type === 'review' && r.final) {
        if (r.final.id !== act.restaurantId) fail('定店结果已变化，请重新打开餐厅', 409)
        recordReview(r, u, act)
        break
      }
      const plan = await currentPlan(r)
      const restaurant = plan.choices.find((c) => c.restaurant.id === act.restaurantId)?.restaurant
      if (!restaurant) fail('餐厅已不在候选中，请刷新后重试', 409)
      // Re-read after async work so two simultaneous votes cannot overwrite each other.
      const previous = r
      r = fresh()
      if (r.final) fail('饭局已定店', 409)
      if (previous.revision !== r.revision && getPlanKey(previous) !== getPlanKey(r))
        fail('推荐有变化，请再试一次', 409)
      if (act.type === 'review') {
        recordReview(r, u, act)
      } else if (act.type === 'final') {
        r.final = restaurant
        message(r, u.id, '已定店，' + r.time + ' 在' + restaurant.name + '见', true)
      } else {
        const votes = new Set(r.votes[act.restaurantId] ?? [])
        if (act.enabled) votes.add(u.id)
        else votes.delete(u.id)
        r.votes[act.restaurantId] = [...votes]
      }
      break
    }
    case 'reopen':
      assertOrganizer(r, u)
      delete r.final
      message(r, u.id, '已重新开放投票', true)
      break
    case 'rotate':
      assertOrganizer(r, u)
      r.invite = id(18)
      break
    case 'remove':
    case 'leave': {
      if (act.type === 'remove') assertOrganizer(r, u)
      removed = act.type === 'leave' ? u.id : act.memberId
      const who = r.members.find((m) => m.id === removed)
      if (!who || who.id === r.host) fail('不能移除发起人')
      r.members = r.members.filter((m) => m.id !== removed)
      for (const k of Object.keys(r.votes)) r.votes[k] = r.votes[k].filter((v) => v !== removed)
      if (act.type === 'remove' && !who.sample) r.invite = id(18)
      message(r, u.id, who.name + ' 已退出饭局', true)
      break
    }
    case 'add': {
      const a = act.restaurant
      if (a.city !== r.city) fail('只能添加同城餐厅')
      if (!r.demo && a.source === 'demo') fail('示例餐厅不能直接加入正式饭局，请搜索真实门店')
      validStart(r.city, a)
      if (r.extra.length >= 12) fail('已添加 12 家餐厅')
      if (!r.extra.some((e) => e.id === a.id)) {
        r.extra.unshift(a)
        message(r, u.id, u.name + ' 推荐了 ' + a.name, true)
      }
      break
    }
  }
  commit(r, removed)
}
function recordReview(
  r: Room,
  u: User,
  act: { restaurantId: string; text: string; rating: number; price?: number },
) {
  const { restaurantId, text, rating, price } = act
  r.reviews = r.reviews.filter((t) => t.restaurantId !== restaurantId || t.user.id !== u.id)
  r.reviews.push({ restaurantId, user: asUser(u), text, rating, price, time: Date.now() })
}
