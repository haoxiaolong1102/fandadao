import { cloudOnly, deviceOnly } from './platform'
import type {
  State,
  Invitation,
  User,
  Plan,
  Place,
  Restaurant,
  Member,
  Preferences,
} from '../shared/domain'
import type { z } from 'zod'
import type { action, create, join } from '../server/validate'

export type Action = z.input<typeof action>
export type Create = z.input<typeof create>
export type Join = z.input<typeof join>
export type MemberSettings = Pick<Member, 'mode' | 'start' | 'limit' | 'tastes'>
export type Profile = Pick<User, 'avatar' | 'name'>
export type InvitePreview = { preview: Invitation; me: User; joined: boolean }

export class NeedsHeliu extends Error {}
async function request<T>(path: string, body?: unknown): Promise<T> {
  if (deviceOnly) {
    const { onDevice } = await import('./ondevice/planner')
    return onDevice<T>(path, body)
  }
  let response: Response
  try {
    response = await fetch('./api' + path, {
      ...(body === undefined
        ? {}
        : {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Fandazi': '1',
              Accept: 'application/vnd.heliu.fandadao+json',
            },
            body: JSON.stringify(body),
          }),
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(23000) : undefined,
      cache: 'no-store',
      redirect: 'error',
    })
  } catch {
    throw new Error('暂时连不上饭局服务，请检查网络后重试')
  }
  const data = await response.json().catch(() => null)
  if (response.status === 401 && data?.needsHeliu) {
    window.dispatchEvent(new Event('dine-signed-out'))
    throw new NeedsHeliu('请先登录合流')
  }
  if (!response.ok || !data) throw Error(data?.error || '加载失败，请重试')
  return data as T
}
export const api = {
  heartbeat: () => request<{ ok: true }>('/device/beat', {}),
  share: (room: string, enabled: boolean) => request<State>('/device/share', { room, enabled }),
  authenticate: (mode: 'register' | 'login', login: string, password: string) =>
    request<State>('/account/' + mode, { login, password }),
  logout: () => request<{ ok: true }>('/account/logout', {}),
  clear: () => request<{ ok: true }>('/device/clear', {}),
  state: (room?: string) => request<State>('/state' + (room ? '?room=' + room : '')),
  open: (id: string) => request<State>('/rooms/' + id + '/open', {}),
  create: (data: Create) => request<State>('/rooms', data),
  invitation: (code: string) =>
    cloudOnly
      ? request<InvitePreview>('/invite', { code })
      : request<InvitePreview>('/invite?code=' + encodeURIComponent(code)),
  join: (data: Join) => request<State>('/join', data),
  disband: (id: string, revision: number) => request<State>('/rooms/' + id + '/disband', { revision }),
  action: (id: string, data: Action) => request<State>('/rooms/' + id + '/action', data),
  edit: (id: string, patch: Partial<Preferences>) => api.action(id, { type: 'edit', patch }),
  profile: (room: string, data: Profile) => request<State>('/profile', { ...data, room }),
  favorite: (restaurant: Restaurant, enabled: boolean) =>
    request<{ favorites: Restaurant[] }>('/favorite', { restaurant, enabled }),
  plan: (id: string, refresh = false) =>
    request<Plan>('/rooms/' + id + '/plan' + (refresh ? '?refresh=1' : '')),
  places: (city: string, q: string) =>
    cloudOnly && !deviceOnly
      ? request<Place[]>('/places', { city, q })
      : request<Place[]>('/places?' + new URLSearchParams({ city, q })),
  food: (id: string, q: string) =>
    cloudOnly && !deviceOnly
      ? request<Restaurant[]>('/rooms/' + id + '/food', { q })
      : request<Restaurant[]>('/rooms/' + id + '/food?' + new URLSearchParams({ q })),
}
