import { deviceOnly } from './platform'
import { useEffect, useState, useRef, useCallback, useMemo } from 'react'
import { api, type Action } from './api'
import {
  feedback,
  getPlanKey,
  type Choice,
  type Member,
  type Restaurant,
  type Plan,
  type State,
} from '../shared/domain'

export type Panel =
  | 'account'
  | 'install'
  | 'companion'
  | 'create'
  | 'members'
  | 'invite'
  | 'chat'
  | 'profile'
  | 'city'
  | 'time'
  | 'budget'
  | 'cuisine'
  | 'mode'
  | 'start'
  | 'info'
  | 'data'
  | 'detail'
  | 'confirm'
  | 'final'
  | 'review'
  | 'edit'
  | 'reopen'
  | 'newFood'
  | 'leave'
  | 'disband'
  | 'weather'
  | 'memberInfo'
  | 'favoriteInfo'
  | 'remove'
  | 'refreshInvite'
  | 'ballots'
export type Page = 'home' | 'rooms' | 'favorites'
export const sorts = ['智能排序', '用时最短', '路程均衡', '评分最高', '价格最低', '票数最多'] as const
export type Sort = (typeof sorts)[number]
const focusedPanels = new Set<Panel | null>(['detail', 'confirm', 'review', 'final', 'info'])
function sorted(choices: Choice[], sort: Sort, { votes, reviews }: State['current']) {
  if (sort === sorts[0]) return choices
  return [...choices].sort((a, b) => {
    if (sort === '用时最短') return a.avg - b.avg || a.max - b.max
    if (sort === '路程均衡') return a.max - a.min - (b.max - b.min) || a.avg - b.avg
    if (sort === '评分最高')
      return (feedback(reviews, b.restaurant).rating ?? 0) - (feedback(reviews, a.restaurant).rating ?? 0)
    if (sort === '价格最低')
      return (
        (feedback(reviews, a.restaurant).price ?? Infinity) -
        (feedback(reviews, b.restaurant).price ?? Infinity)
      )
    if (sort === '票数最多')
      return (votes[b.restaurant.id]?.length ?? 0) - (votes[a.restaurant.id]?.length ?? 0)
    return 0
  })
}
export function useDinner(initial: State) {
  const [state, setState] = useState(initial)
  useEffect(() => {
    if (!initial.desktop) return
    const beat = () => void api.heartbeat().catch(() => {})
    beat()
    const timer = window.setInterval(beat, 45000)
    return () => window.clearInterval(timer)
  }, [initial.desktop])
  const [page, changePage] = useState<Page>('home')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [sort, changeSort] = useState<Sort>(sorts[0])
  const [orderPage, setOrderPage] = useState(0)
  const [currentChoice, setCurrentChoice] = useState<string>()
  const [memberId, setMemberId] = useState<string>()
  const [selectedFav, selectFav] = useState<Restaurant>()
  const [plan, setPlan] = useState<Plan>()
  const [loadedKey, setLoadedKey] = useState('')
  const [planError, setPlanError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [connected, setConnected] = useState(true)
  const [lastSeen, setSeen] = useState(0)
  const room = state.current,
    me = state.me
  const my = room.members.find((m) => m.id === me.id)!
  const host = room.host === me.id
  const planKey = getPlanKey(room)
  const reference = useRef(state)
  reference.current = state
  const toastTimer = useRef<number | undefined>(undefined)
  const notify = useCallback((text: string) => {
    clearTimeout(toastTimer.current)
    setToast(text)
    toastTimer.current = window.setTimeout(() => setToast(''), 2850)
  }, [])
  const requestSeq = useRef(0)
  const sync = useCallback(async () => {
    const prev = reference.current
    try {
      const data = await api.state(prev.current.id)
      if (data.me.id !== prev.me.id) {
        location.reload()
        return
      }
      setState((old) =>
        old.current.id === data.current.id && old.current.revision <= data.current.revision ? data : old,
      )
      setConnected(true)
    } catch (error) {
      if (String(error).includes('访问这个饭局')) {
        const data = await api.state()
        if (data.me.id !== prev.me.id) {
          location.reload()
          return
        }
        setState(data)
        setPanel(null)
        notify('已退出或解散该饭局')
      } else setConnected(false)
    }
  }, [notify])
  useEffect(() => {
    if (deviceOnly) return () => clearTimeout(toastTimer.current)
    const stream = new EventSource('./api/events')
    // Also refresh the first time: another guest may have joined between
    // this client's initial response and subscription to the room stream.
    stream.onopen = () => {
      void sync()
      setConnected(true)
    }
    stream.onerror = () => setConnected(false)
    stream.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      if (
        msg.id !== reference.current.current.id ||
        msg.removed ||
        msg.revision > reference.current.current.revision
      )
        void sync()
    }
    const awake = () => {
      if (!document.hidden) void sync()
    }
    document.addEventListener('visibilitychange', awake)
    return () => {
      stream.close()
      document.removeEventListener('visibilitychange', awake)
      clearTimeout(toastTimer.current)
    }
  }, [sync])
  useEffect(() => {
    try {
      setSeen(Number(localStorage.getItem('fd-seen-' + room.id)) || 0)
    } catch {
      setSeen(0)
    }
  }, [room.id])
  useEffect(() => {
    if (panel === 'chat') {
      const t = room.messages.at(-1)?.time ?? 0
      try {
        localStorage.setItem('fd-seen-' + room.id, String(t))
      } catch {
        /* Chat still works if site storage is blocked. */
      }
      setSeen(t)
    }
  }, [panel, room.id, room.messages])
  const unread = room.messages.filter((m) => m.from !== me.id && !m.system && m.time > lastSeen).length
  const requestPlan = useCallback(
    async (refresh = false) => {
      const seq = ++requestSeq.current,
        id = reference.current.current.id
      const key = getPlanKey(reference.current.current)
      setLoading(true)
      setPlanError('')
      try {
        const next = await api.plan(id, refresh)
        if (seq !== requestSeq.current || key !== getPlanKey(reference.current.current)) return
        setLoadedKey(key)
        setPlan(next)
        if (refresh) notify(next.notice || '已更新推荐和出行时间')
      } catch (error) {
        if (seq !== requestSeq.current) return
        setPlanError((error as Error).message)
      } finally {
        if (seq === requestSeq.current) setLoading(false)
      }
    },
    [notify],
  )
  const lastRoom = useRef('')
  useEffect(() => {
    if (lastRoom.current !== room.id) {
      setPlan(undefined)
      setMemberId(undefined)
      lastRoom.current = room.id
    }
    if (
      panel === 'confirm' ||
      (room.final && panel === 'ballots') ||
      (!room.final && ['reopen', 'final'].includes(panel ?? ''))
    ) {
      setPanel(null)
      notify(room.final ? '饭局已定店' : '饭局条件有变化，请重新查看候选')
    }
    if (!focusedPanels.has(panel)) {
      setOrderPage(0)
      setCurrentChoice(undefined)
    }
    void requestPlan()
  }, [planKey, requestPlan, room.id, notify])
  useEffect(() => {
    if (!state.amap) return
    const timer = setInterval(() => {
      if (!document.hidden && page === 'home' && !panel && !loading) void requestPlan()
    }, 150000)
    return () => clearInterval(timer)
  }, [state.amap, panel, page, loading, requestPlan])
  async function apply(task: () => Promise<State>, after: Panel | null | false = null, notice?: string) {
    if (busy) return false
    setBusy(true)
    try {
      const data = await task()
      setState((old) =>
        old.current.id === data.current.id && old.current.revision > data.current.revision ? old : data,
      )
      if (after !== false) show(after)
      if (notice) notify(notice)
      return true
    } catch (e) {
      notify((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const act = (a: Action, after: Panel | null | false = null, text?: string) =>
    apply(() => api.action(room.id, a), after, text)
  const close = () => show(null)
  const inFavorites = (r: Restaurant) => state.favorites.some((f) => f.id === r.id)
  const saving = useRef(new Set<string>())
  async function favorite(r: Restaurant) {
    if (saving.current.has(r.id)) return
    saving.current.add(r.id)
    const next = !inFavorites(r)
    try {
      const data = await api.favorite(r, next)
      setState((old) => ({ ...old, favorites: data.favorites }))
      notify(next ? '已加入我的收藏' : '已取消收藏')
    } catch (e) {
      notify((e as Error).message)
    } finally {
      saving.current.delete(r.id)
    }
  }
  const voted = (r: Restaurant) => room.votes[r.id]?.includes(me.id) ?? false
  async function vote(r: Restaurant) {
    if (room.final) return notify('这场饭局已定店')
    const yes = !voted(r)
    return act(
      { type: 'vote', restaurantId: r.id, enabled: yes },
      false,
      yes ? '投票成功，还可以选其他喜欢的店' : '已撤回这一票',
    )
  }
  const all = useMemo(() => {
    const list = plan?.choices ?? []
    return room.final ? list.filter((c) => c.restaurant.id === room.final?.id) : sorted(list, sort, room)
  }, [plan, sort, room])
  const totalPages = Math.max(1, Math.ceil(all.length / 3))
  const pinned = focusedPanels.has(panel) && !!currentChoice
  const targetIndex = pinned ? all.findIndex((c) => c.restaurant.id === currentChoice) : -1
  const batch = targetIndex >= 0 ? Math.floor(targetIndex / 3) : orderPage % totalPages
  const choices = useMemo(() => all.slice(batch * 3, batch * 3 + 3), [all, batch])
  const selected: Choice | undefined =
    choices.find((c) => c.restaurant.id === currentChoice) ?? (pinned ? undefined : choices[0])
  // An open dialog stays bound to the exact restaurant, even when incoming
  // votes reorder the list or another member changes the whole recommendation.
  useEffect(() => {
    if (pinned && targetIndex === -1 && loadedKey === planKey) {
      setPanel(null)
      setCurrentChoice(undefined)
      setOrderPage(0)
      notify(room.final ? '已定在' + room.final.name : '这家店已不在当前候选中，请重新选择')
    }
  }, [pinned, targetIndex, loadedKey, planKey, notify, room.final])
  function show(p: Panel | null) {
    if (focusedPanels.has(p)) setCurrentChoice(selected?.restaurant.id ?? room.final?.id)
    if (targetIndex >= 0) setOrderPage(batch)
    setPanel(p)
  }
  const selectedMember = room.members.find((m) => m.id === memberId) ?? my
  function select(c: Choice, details = false) {
    setCurrentChoice(c.restaurant.id)
    const i = all.findIndex((o) => o.restaurant.id === c.restaurant.id)
    if (i >= 0) setOrderPage(Math.floor(i / 3))
    if (details) setPanel('detail')
  }
  function setSort(sort: Sort) {
    setOrderPage(0)
    setCurrentChoice(undefined)
    changeSort(sort)
  }
  function nextBatch() {
    if (totalPages === 1) {
      void requestPlan(true)
      return
    }
    setOrderPage((n) => (n + 1) % totalPages)
    setCurrentChoice(undefined)
  }
  function openMember(m: Member) {
    setMemberId(m.id)
    show(m.id === me.id || (host && m.sample) ? 'start' : 'memberInfo')
  }
  function go(page: Page) {
    show(null)
    changePage(page)
    window.scrollTo({ top: 0, behavior: 'instant' })
    if (page === 'rooms') void sync()
  }
  async function enter(id: string) {
    if (id === room.id || (await apply(() => api.open(id)))) {
      setSort('智能排序')
      go('home')
    }
  }
  return {
    state,
    room,
    me,
    my,
    host,
    apply,
    act,
    close,
    panel,
    show,
    page,
    go,
    plan,
    toast,
    notify,
    busy,
    loading,
    connected,
    unread,
    all,
    sort,
    setSort,
    totalPages,
    batch,
    nextBatch,
    choices,
    selected,
    select,
    voted,
    vote,
    inFavorites,
    favorite,
    selectedMember,
    openMember,
    setMemberId,
    selectedFav,
    selectFav,
    requestPlan,
    planError,
    enter,
    sync,
  }
}
export type Dinner = ReturnType<typeof useDinner>
