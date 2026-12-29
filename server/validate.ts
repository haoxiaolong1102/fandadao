import { z } from 'zod'
import { cities } from '../shared/cities'
import { categories, avatarOrder } from '../shared/domain'

const label = (max: number) => z.string().trim().min(1).max(max)
const num = z.number().int().min(0).max(10000)
const uniqueCategories = z
  .array(z.enum(categories))
  .max(categories.length)
  .transform((v) => [...new Set(v)])
const city = label(12).refine((v) => cities.some((c) => c.name === v))
const point = z.object({ lat: z.number().min(15).max(54), lng: z.number().min(72).max(136) })
const place = point.extend({ name: label(50) })
const uid = z
  .string()
  .regex(/^[A-Za-z0-9_-]{4,100}$/)
  .refine((v) => !(v in Object.prototype))
const prefs = z.object({
  title: label(28),
  city,
  date: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  low: num,
  high: num,
  cuisines: uniqueCategories,
  avoid: z.boolean(),
})
export const profile = z.object({
  name: label(14),
  avatar: z
    .number()
    .int()
    .min(0)
    .max(avatarOrder.length - 1),
})
const member = z.object({
  start: place,
  mode: z.enum(['drive', 'walk', 'bike', 'transit']),
  tastes: uniqueCategories,
  limit: num,
})
export const restaurant = point.extend({
  id: uid,
  name: label(80),
  area: label(40),
  address: z.string().trim().max(120),
  city,
  price: num.optional(),
  rating: z.number().min(0).max(5).optional(),
  category: z.enum(categories),
  photo: z.number().int().min(0).max(17),
  dishes: z.array(label(30)).max(6).optional(),
  source: z.enum(['amap', 'demo', 'osm', 'custom']),
  openHours: z.string().max(120).optional(),
  externalId: label(50).optional(),
})
export const create = z.object({ prefs, member, profile: profile.optional() })
export const join = z.object({ invite: uid, profile, member })
export const search = z.object({ city, q: z.string().trim().max(60).default('') })
export const favorite = z.object({ restaurant, enabled: z.boolean() })
export const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('edit'), patch: prefs.partial(), revision: z.number().int().optional() }),
  z.object({ type: z.literal('start'), target: uid, member }),
  z.object({ type: z.literal('companion'), profile, member }),
  z.object({ type: z.literal('vote'), restaurantId: uid, enabled: z.boolean() }),
  z.object({ type: z.literal('message'), text: label(450) }),
  z.object({ type: z.literal('final'), restaurantId: uid }),
  z.object({ type: z.literal('reopen') }),
  z.object({
    type: z.literal('review'),
    restaurantId: uid,
    rating: z.number().int().min(1).max(5),
    price: num.min(1).optional(),
    text: z.string().trim().max(240),
  }),
  z.object({ type: z.literal('rotate') }),
  z.object({ type: z.literal('remove'), memberId: uid }),
  z.object({ type: z.literal('add'), restaurant }),
  z.object({ type: z.literal('leave') }),
])
