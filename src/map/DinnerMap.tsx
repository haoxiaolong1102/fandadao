import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type CSSProperties,
} from 'react'
import { ChevronRight, LocateFixed, Maximize, Minus, Plus, Shrink } from 'lucide-react'
import type { Choice, Member, Room, Point, MapData } from '../../shared/domain'
import { shortName, modeNames } from '../../shared/domain'
import { frame, project, loadMap, paint, inverted, longitude, type View, type XY } from './render'
import { Avatar, motionColors, SmallLoader, Stars } from '../ui/bits'

interface Props {
  room: Room
  meId: string
  choices: Choice[]
  selected?: Choice
  onSelect: (choice: Choice) => void
  onMember: (member: Member) => void
  onInfo: () => void
  onDetail: () => void
  onData: () => void
  loading: boolean
  rain: boolean
}
function roadPath(path: number[], view: View) {
  let d = ''
  for (let i = 0; i < path.length; i += 2) {
    const p = project({ lng: path[i], lat: path[i + 1] }, view)
    d += (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)
  }
  return d
}
function arc(a: XY, b: XY, n: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const sign = n % 2 === 0 ? 1 : -1
  const curve = Math.min(48, Math.hypot(dx, dy) * 0.19) * sign
  const norm = Math.max(1, Math.hypot(dx, dy))
  return (
    'M ' +
    a.x +
    ' ' +
    a.y +
    ' Q ' +
    ((a.x + b.x) / 2 + (curve * dy) / norm) +
    ' ' +
    ((a.y + b.y) / 2 - (curve * dx) / norm) +
    ' ' +
    b.x +
    ' ' +
    b.y
  )
}
function constrain(current: View, ref: View) {
  const limit = Math.max((4 / ref.scale) * 40, 7)
  const scale = Math.max(Math.min(24, ref.scale * 0.66), Math.min(360, current.scale))
  const lng = Math.max(ref.lng - limit / 95, Math.min(ref.lng + limit / 95, current.lng))
  const lat = Math.max(ref.lat - limit / 111, Math.min(ref.lat + limit / 111, current.lat))
  return { ...current, lng, lat, scale }
}
// Reserve actual label rectangles, as circles alone miss the restaurant
// title above a pin and the time label under a face. Offset only colliding
// markers and connect each one back to its unmodified geographic coordinate.
function pinOffsets(
  members: Member[],
  choices: Choice[],
  selected: Choice | undefined,
  v: View,
  traffic: boolean,
) {
  type Rect = [number, number, number, number]
  const small = window.matchMedia('(max-width: 760px)').matches
  const compact = members.length > (small || v.w < 580 ? 4 : 7)
  const busy: Rect[] = [
    [0, 0, traffic ? (small ? 245 : 276) : small ? 124 : 136, small ? 49 : 62],
    [v.w - 62, 0, v.w, small ? 49 : 63],
    [v.w - 63, v.h - (small ? 151 : 178), v.w, v.h],
    [0, v.h - (small ? 66 : 118), Math.min(v.w - 74, small ? 262 : 385), v.h],
  ]
  function add(p: Point, type: 'member' | 'food' | 'active', label: string) {
    const original = project(p, v)
    const bounds = ({ x, y }: XY): Rect[] => {
      if (type === 'food')
        return small ? [[x - 22, y - 40, x + 22, y + 4]] : [[x - 25, y - 47, x + 25, y + 5]]
      if (type === 'active') {
        const half = Math.min(small ? 66 : 119, Math.ceil(label.length * (small ? 6 : 7)) + 23)
        return small
          ? [
              [x - 31, y - 58, x + 31, y + 4],
              [x - half, y - 86, x + half, y - 54],
            ]
          : [
              [x - 38, y - 71, x + 38, y + 5],
              [x - half, y - 109, x + half, y - 67],
            ]
      }
      if (compact) return small ? [[x - 17, y - 19, x + 17, y + 16]] : [[x - 22, y - 24, x + 22, y + 20]]
      const half = Math.min(small ? 58 : 84, (small ? 40 : 48) + Math.max(0, label.length - 1) * 6)
      return small
        ? [
            [x - 23, y - 39, x + 23, y + 6],
            [x - half, y + 5, x + half, y + 35],
          ]
        : [
            [x - 29, y - 49, x + 29, y + 10],
            [x - half, y + 8, x + half, y + 44],
          ]
    }
    function fits(pt: XY) {
      return bounds(pt).every(
        ([l, t, r, b]) =>
          l > 1 &&
          t > 1 &&
          r < v.w - 1 &&
          b < v.h - 1 &&
          !busy.some(([x1, y1, x2, y2]) => l < x2 + 2 && r > x1 - 2 && t < y2 + 2 && b > y1 - 2),
      )
    }
    let origin = original
    if (!fits(origin) && original.x >= 0 && original.x < v.w && original.y >= 0 && original.y < v.h) {
      search: for (let radius = 9; radius <= Math.min(340, Math.max(v.w, v.h) * 0.86); radius += 8) {
        for (let i = 0; i < 24; i++) {
          const a = Math.PI / 4 + (i * Math.PI) / 12
          const point = { x: original.x + Math.cos(a) * radius, y: original.y + Math.sin(a) * radius }
          if (fits(point)) {
            origin = point
            break search
          }
        }
      }
    }
    busy.push(...bounds(origin))
    return { ...origin, original, shifted: origin !== original }
  }
  const active = selected
    ? add(selected.restaurant, 'active', shortName(selected.restaurant.name))
    : undefined
  const people = members.map((m) => add(m.start, 'member', m.name))
  const food = choices.map((c) =>
    active && c.restaurant.id === selected?.restaurant.id ? active : add(c.restaurant, 'food', ''),
  )
  return { people, food, active, compact }
}

export function DinnerMap({
  room,
  meId,
  choices,
  selected,
  onSelect,
  onMember,
  onInfo,
  onDetail,
  onData,
  loading,
  rain,
}: Props) {
  const box = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const [data, setData] = useState<MapData>()
  const [size, setSize] = useState({ w: 1, h: 1 })
  const [failed, setFailed] = useState(false)
  const [traffic, setTraffic] = useState(false)
  const [full, setFull] = useState(false)
  const [manual, setManual] = useState<View>()
  const [moving, setMoving] = useState(false)
  const activePointers = useRef(new Map<number, XY>())
  const baseline = useRef<{ at: XY; view: View; dist: number } | undefined>(undefined)
  const [attempt, reload] = useState(0)
  const base = useMemo(() => frame(size, room.members, choices), [room.members, choices, size])
  const frameKey = JSON.stringify([
    room.id,
    room.members.map((m) => m.start),
    choices.map((c) => c.restaurant.id).sort(),
    size,
  ])
  const v = manual ?? base
  const markers = useMemo(
    () => pinOffsets(room.members, choices, selected, v, traffic),
    [room.members, choices, selected, v, traffic],
  )
  const focus = markers.active
  useLayoutEffect(() => {
    setManual(undefined)
  }, [frameKey])
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }),
    )
    if (box.current) observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    setData(undefined)
    setFailed(false)
    let ignore = false
    loadMap(room.city)
      .then((d) => {
        if (!ignore) setData(d)
      })
      .catch(() => {
        if (!ignore) setFailed(true)
      })
    return () => {
      ignore = true
    }
  }, [room.city, attempt])
  useEffect(() => {
    if (!full) return
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const esc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFull(false)
    }
    document.addEventListener('keydown', esc)
    return () => {
      document.body.style.overflow = old
      document.removeEventListener('keydown', esc)
    }
  }, [full])
  const positions = JSON.stringify([...markers.people, ...markers.food, focus])
  useLayoutEffect(() => {
    const el = canvas.current
    if (!el || !data || v.w < 2) return
    const blocked = [
      ...markers.people.map((m) => ({ x: m.x - 50, y: m.y - 43, w: 100, h: 92 })),
      ...markers.food.map((m) => ({ x: m.x - 19, y: m.y - 38, w: 38, h: 46 })),
    ]
    if (focus) blocked.push({ x: focus.x - 70, y: focus.y - 100, w: 140, h: 80 })
    const raf = requestAnimationFrame(() =>
      paint(
        el,
        room.city,
        data,
        v,
        traffic,
        blocked,
        !!selected?.trips.some((t) => t.source === 'amap'),
        room.time,
        rain,
      ),
    )
    return () => cancelAnimationFrame(raf)
  }, [data, v.w, v.h, v.scale, v.lng, v.lat, traffic, positions, room.city, selected, room.time, rain])
  function zoom(factor: number, anchor: XY = { x: v.w / 2, y: v.h / 2 }) {
    setManual((prev) => {
      const view = prev ?? base
      const before = inverted(anchor, view)
      const next = constrain({ ...view, scale: view.scale * factor }, base)
      const after = inverted(anchor, next)
      return constrain(
        { ...next, lng: next.lng + before.lng - after.lng, lat: next.lat + before.lat - after.lat },
        base,
      )
    })
  }
  const zoomCallback = useRef(zoom)
  zoomCallback.current = zoom
  useEffect(() => {
    const el = box.current!
    const wheel = (e: WheelEvent) => {
      if (!full && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      zoomCallback.current(Math.exp(-e.deltaY * 0.005), {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [full])
  function pointerInfo() {
    const [a, b] = Array.from(activePointers.current.values())
    if (!a) return
    return {
      at: b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a,
      dist: b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 0,
    }
  }
  function startMove(e: ReactPointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button,a') || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    baseline.current = { ...pointerInfo()!, view: v }
  }
  function drag(e: ReactPointerEvent<HTMLDivElement>) {
    if (!activePointers.current.has(e.pointerId) || !baseline.current) return
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = pointerInfo()!,
      start = baseline.current,
      baseView = start.view
    const factor = now.dist && start.dist ? now.dist / start.dist : 1
    const dx = now.at.x - start.at.x,
      dy = now.at.y - start.at.y
    if (Math.hypot(dx, dy) < 2 && factor === 1) return
    setMoving(true)
    setManual(
      constrain(
        {
          ...baseView,
          lng: baseView.lng - dx / baseView.scale / longitude(baseView.lat),
          lat: baseView.lat + dy / baseView.scale / 111.2,
          scale: baseView.scale * factor,
        },
        base,
      ),
    )
  }
  function finish(e: ReactPointerEvent<HTMLDivElement>) {
    activePointers.current.delete(e.pointerId)
    const other = pointerInfo()
    baseline.current = other ? { ...other, view: v } : undefined
    if (!other) setMoving(false)
  }
  const hasAmap = !!selected?.trips.some((t) => t.source === 'amap')
  const live = !!selected?.trips.some(
    (t) =>
      t.source === 'amap' && t.mode === 'drive' && t.segments?.some((s) => s.status && s.status !== '未知'),
  )
  const selectedIndex = selected ? choices.indexOf(selected) : -1
  const visible = (pt: XY) => pt.x > -60 && pt.x < v.w + 60 && pt.y > -64 && pt.y < v.h + 60
  const mixed = hasAmap && selected?.trips.some((t) => t.source !== 'amap')
  const status = room.demo ? '示例饭局' : mixed ? '部分估算' : hasAmap ? '高德路线' : '行程估算'
  return (
    <section
      aria-label="约饭地图"
      ref={box}
      className={'dinner-map' + (full ? ' full' : '') + (moving ? ' moving' : '')}
      onPointerDown={startMove}
      onPointerMove={drag}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <canvas ref={canvas} className="map-canvas" aria-hidden />
      {!data &&
        (failed ? (
          <button onClick={() => reload((x) => x + 1)} className="map-loading">
            地图加载失败，点击重试
          </button>
        ) : (
          <div className="map-loading">
            <SmallLoader />
            正在加载地图
          </div>
        ))}
      {data && v.w > 2 && (
        <>
          {focus && visible(focus) && (
            <span aria-hidden className="pin-range" style={{ left: focus.x, top: focus.y }} />
          )}
          <svg className="routes" width={v.w} height={v.h} key={selected?.restaurant.id} aria-hidden>
            {focus &&
              room.members.map((m, i) => {
                const start = markers.people[i],
                  t = selected?.trips.find((v) => v.userId === m.id)
                const actual = traffic && t?.path && t.path.length >= 4
                const d = actual ? roadPath(t!.path!, v) : arc(start.original, focus.original, i)
                return (
                  <g key={m.id}>
                    <path d={d} stroke="#0b1121" strokeOpacity=".78" strokeWidth={actual ? 6.3 : 5.7} />
                    <path
                      d={d}
                      stroke={motionColors[i]}
                      strokeWidth={actual ? 3.9 : 3.65}
                      strokeDasharray={actual ? undefined : '7 7'}
                      className="route-line"
                    />
                    {traffic &&
                      t?.segments?.map((s, j) => (
                        <path
                          key={j}
                          d={roadPath(s.path, v)}
                          stroke={
                            s.status.includes('拥堵')
                              ? '#e95741'
                              : s.status === '缓行'
                                ? '#f4af34'
                                : s.status === '畅通'
                                  ? '#2db782'
                                  : '#94999e'
                          }
                          strokeWidth="4.3"
                        />
                      ))}
                  </g>
                )
              })}
            {[...markers.people, ...markers.food]
              .filter((t) => t.shifted)
              .map((t, j) => (
                <g key={j}>
                  <line
                    x1={t.x}
                    y1={t.y}
                    x2={t.original.x}
                    y2={t.original.y}
                    stroke="#bbc6d9"
                    strokeWidth="1.5"
                    strokeDasharray="2 3"
                  />
                  <circle
                    cx={t.original.x}
                    cy={t.original.y}
                    r="3.5"
                    fill="#d5e3fc"
                    stroke="#111721"
                    strokeWidth="1.5"
                  />
                </g>
              ))}
          </svg>
          {room.members.map((m, i) => {
            const p = markers.people[i]
            if (!visible(p)) return null
            const t = selected?.trips.find((t) => t.userId === m.id)
            const who = m.id === meId ? '我' : m.name
            return (
              <button
                type="button"
                className={'person-marker' + (markers.compact ? ' compact' : '')}
                onClick={() => onMember(m)}
                key={m.id}
                style={{ left: p.x, top: p.y, '--route': motionColors[i] } as CSSProperties}
                aria-label={who + '从' + m.start.name + '出发' + (t ? '，约' + t.minutes + '分钟' : '')}
                title={
                  who +
                  ' · ' +
                  m.start.name +
                  ' · ' +
                  modeNames[m.mode] +
                  (t ? '约 ' + t.minutes + ' 分钟' : '')
                }
              >
                <span className="person-pic">
                  <Avatar index={m.avatar} size={42} />
                </span>
                <span className="person-info">
                  <b>{who}</b>
                  {t && (
                    <>
                      <i />
                      <strong>{t.minutes} 分钟</strong>
                    </>
                  )}
                </span>
              </button>
            )
          })}
          {choices.map((c, i) => {
            const p = markers.food[i],
              r = c.restaurant,
              active = i === selectedIndex
            if (!visible(p)) return null
            return (
              <button
                type="button"
                key={r.id}
                className={'map-pin' + (active ? ' selected' : '')}
                style={{ left: p.x, top: p.y }}
                aria-label={(active ? '查看' : '选择') + r.name}
                title={r.name}
                onClick={() => (active ? onDetail() : onSelect(c))}
              >
                {active && (
                  <>
                    <span className="map-name">
                      {shortName(r.name)}
                      <ChevronRight size={14} />
                    </span>
                  </>
                )}
                <span className="pin-body">
                  <span>
                    {active ? (
                      <img className="pin-bowl" src="./brand/bowl.svg" alt="" width="32" height="32" />
                    ) : (
                      i + 1
                    )}
                  </span>
                </span>
              </button>
            )
          })}
        </>
      )}
      <div className="map-tools">
        <button
          type="button"
          className="traffic-control map-tool"
          role="switch"
          aria-checked={traffic}
          aria-label="显示路况和路线"
          onClick={() => setTraffic((t) => !t)}
        >
          <span className="traffic-light">
            <i />
            <i />
            <i />
          </span>
          路况
          <span className={'toggle ' + (traffic ? 'enabled' : '')}>
            <span />
          </span>
        </button>
        {traffic && (
          <span className="map-legend">
            <i />
            {live ? '高德路况' : hasAmap ? '暂无拥堵详情' : '模拟路况'}
            {(live || !hasAmap) && (
              <>
                <span />
                <span />
                <span />
              </>
            )}
          </span>
        )}
      </div>
      <button
        type="button"
        className="map-tool map-full"
        aria-label={full ? '退出全屏' : '全屏地图'}
        title={full ? '退出全屏' : '全屏地图'}
        onClick={() => setFull((n) => !n)}
      >
        {full ? <Shrink size={19} /> : <Maximize size={18} />}
      </button>
      <div className="map-right">
        <button
          className="map-tool locate"
          title="回到全部成员"
          aria-label="回到全部成员"
          onClick={() => setManual(undefined)}
        >
          <LocateFixed size={20} />
        </button>
        <div className="map-tool zoom">
          <button onClick={() => zoom(1.35)} title="放大" aria-label="放大">
            <Plus size={20} />
          </button>
          <button onClick={() => zoom(1 / 1.35)} title="缩小" aria-label="缩小">
            <Minus size={20} />
          </button>
        </div>
      </div>
      {selected && (
        <button type="button" className="map-insight" onClick={onInfo}>
          <span className="magic-badge">{loading ? <SmallLoader /> : <Stars size={23} />}</span>
          <span className="compact-insight">
            {selected.restaurant.area} <i>·</i> 平均 {selected.avg} 分钟
          </span>
          <span className="insight-copy">
            <strong>
              {room.final ? '已定在 ' : selectedIndex === 0 ? '推荐在 ' : '考虑在 '}
              <em>{selected.restaurant.area}</em>
              {!room.final ? ' 碰面' : ' 见面'}
            </strong>
            <small>
              {room.members.length} 人平均 <b>{selected.avg}</b> 分钟到达
              {room.members.length > 1 && (
                <>
                  ，最远 <b>{selected.max}</b> 分钟
                </>
              )}
            </small>
          </span>
          <ChevronRight size={18} className="insight-next" />
        </button>
      )}
      <div className="map-credit">
        <button onClick={onData}>
          {status} · {traffic ? (live ? '高德路况' : hasAmap ? '路线示意' : '路况模拟') : '路线示意'}
        </button>
        <a href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">
          © OpenStreetMap
        </a>
        {room.city !== '上海' && (
          <a href="https://openmaptiles.org/" rel="noreferrer" target="_blank">
            © OpenMapTiles
          </a>
        )}
      </div>
    </section>
  )
}
