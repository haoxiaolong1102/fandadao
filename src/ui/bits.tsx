import { type CSSProperties, type ReactNode, useEffect, useRef, useId } from 'react'
import { createPortal } from 'react-dom'
import {
  Bike,
  BusFront,
  Car,
  Check,
  ChevronDown,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Footprints,
  LoaderCircle,
  MapPin,
  Plus,
  Star,
  Sun,
  X,
} from 'lucide-react'
import type { Category, Mode, User, Restaurant, Weather, Review } from '../../shared/domain'
import { categories, feedback, modeNames } from '../../shared/domain'

export function Logo() {
  return (
    <span className="logo">
      <img src="./brand/logo.svg" width="128" height="42" alt="饭搭岛" />
    </span>
  )
}

export const motionColors = [
  '#77b5ff',
  '#65ebcb',
  '#c1a3ff',
  '#ffae79',
  '#60d9ff',
  '#f991c8',
  '#adbcda',
  '#ffcd64',
  '#a1a5ff',
  '#9be69d',
  '#ff9393',
  '#eab1a1',
]
export function period(t: number) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(t)
}
export function Stars({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" fill="currentColor" aria-hidden>
      <path d="M11.1 4.6a1.02 1.02 0 0 1 1.96 0l1.24 4.54a5 5 0 0 0 3.5 3.5l4.54 1.24a1.02 1.02 0 0 1 0 1.96l-4.54 1.24a5 5 0 0 0-3.5 3.5l-1.24 4.1a1.02 1.02 0 0 1-1.96 0l-1.24-4.1a5 5 0 0 0-3.5-3.5l-4.54-1.24a1.02 1.02 0 0 1 0-1.96l4.54-1.24a5 5 0 0 0 3.5-3.5Z" />
      <path d="M20 1a.67.67 0 0 1 1.3 0c.7 3.2 1 3.6 4 4.3a.66.66 0 0 1 0 1.28c-3 .7-3.3 1.1-4 4.08a.66.66 0 0 1-1.3 0c-.7-3-1-3.38-4.05-4.08a.66.66 0 0 1 0-1.28C19 4.6 19.3 4.2 20 1ZM4 2.7q.3-1.05.68 0l.56 1.56 1.7.64q.78.42 0 .7l-1.7.64-.56 1.57q-.38 1.05-.68 0L3.4 6.24l-1.67-.65q-.87-.34 0-.68l1.67-.65Z" />
    </svg>
  )
}
export function WeatherIcon({ data, size = 23 }: { data: Weather | null | undefined; size?: number }) {
  const code = data?.code
  if (code == null) return <Cloud size={size} color="#8c9bad" />
  if (code === 0) return <Sun size={size} strokeWidth={2.2} fill="#ffbf33" color="#ffac1a" />
  if (code === 1 || code === 2)
    return (
      <svg viewBox="0 0 28 26" width={size + 3} height={size} fill="none" aria-hidden>
        <circle cx="11" cy="11" r="6.5" fill="#ffbf32" />
        <path
          d="M11 1v2m0 16v2M1 11h2m16 0h2M4 4l1.5 1.5m11 11L18 18M4 18l1.5-1.5m11-11L18 4"
          stroke="#ffb419"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M10 24a4.5 4.5 0 1 1 1.2-8.9A6.7 6.7 0 0 1 24 17a3.55 3.55 0 0 1-1 7Z"
          fill="#b6d1ed"
          stroke="white"
          strokeWidth="1"
        />
      </svg>
    )
  const Icon =
    code === 3
      ? Cloud
      : code < 50
        ? CloudFog
        : code >= 95
          ? CloudLightning
          : (code >= 70 && code < 80) || code >= 85
            ? CloudSnow
            : code < 60
              ? CloudDrizzle
              : CloudRain
  return <Icon size={size} color="#7794b2" fill="#dcebf6" />
}
export function ModeIcon({ mode, size = 18 }: { mode: Mode; size?: number }) {
  const Icon = { drive: Car, walk: Footprints, bike: Bike, transit: BusFront }[mode]
  return <Icon size={size} />
}
const crewColors = ['#b7d971', '#74ded6', '#ffc076', '#bba7f4', '#97bdf8', '#f1a4c1', '#ffe2ae']

export function Avatar({
  index,
  size = 34,
  name = '',
  className = '',
}: {
  index: number
  size?: number
  name?: string
  className?: string
}) {
  const crew = index >= 9
  const frame = index - 9
  const style = {
    width: size,
    height: size,
    backgroundColor: crew ? crewColors[frame] : undefined,
    backgroundPosition: crew
      ? (frame / 6) * 100 + '% 5%'
      : (index % 3) * 50 + '% ' + Math.floor(index / 3) * 50 + '%',
  }
  return (
    <span
      title={name}
      aria-label={name || undefined}
      role={name ? 'img' : undefined}
      className={(crew ? 'avatar crew ' : 'avatar ') + className}
      style={style}
    />
  )
}
export function Faces({ users, size = 34, max = 4 }: { users: User[]; size?: number; max?: number }) {
  return (
    <span className="faces" style={{ '--overlap': -size * 0.24 + 'px' } as CSSProperties}>
      {users.slice(0, max).map((m) => (
        <Avatar key={m.id} index={m.avatar} size={size} name={m.name} />
      ))}
      {users.length > max && (
        <span className="face-count" style={{ width: size, height: size }}>
          +{users.length - max}
        </span>
      )}
    </span>
  )
}
export function FoodImage({
  r,
  children,
  className = '',
}: {
  r: Restaurant
  children?: ReactNode
  className?: string
}) {
  const style = {
    backgroundImage: r.photo >= 9 ? 'url(./images/food-local.webp)' : undefined,
    backgroundPosition: (r.photo % 3) * 50 + '% ' + Math.floor((r.photo % 9) / 3) * 50 + '%',
  }
  return (
    <span
      className={'food-image ' + className}
      style={style}
      role="img"
      aria-label={r.category + '菜品示意图'}
    >
      {children}
    </span>
  )
}
export function FoodMeta({ r, reviews = [] }: { r: Restaurant; reviews?: Review[] }) {
  const { localRating, price, rating } = feedback(reviews, r)
  if (!rating && !price)
    return (
      <div className="food-meta local-meta">
        <span>
          <MapPin size={14} />
          {r.area}
        </span>
        <i />
        <span>{r.category}</span>
        <i />
        <span>价格待确认</span>
      </div>
    )
  return (
    <div className="food-meta">
      {rating ? (
        <span className="rating" title={localRating ? '本局饭友评分' : '餐厅评分'}>
          <Star size={15} strokeWidth={2.25} fill="currentColor" />
          {rating.toFixed(1)}
          {localRating && <small>饭友</small>}
        </span>
      ) : (
        <span>暂无评分</span>
      )}
      <i />
      {price ? (
        <span title={!r.price ? '本局饭友提供的人均价格' : '参考人均'}>
          {!r.price ? '约' : ''}¥{price}/人
        </span>
      ) : (
        <span>价格待确认</span>
      )}
      <i />
      <span>{r.category}</span>
    </div>
  )
}
export function SmallLoader() {
  return <LoaderCircle className="spin" size={18} />
}
export function BusyPage() {
  return (
    <main className="center-page">
      <Logo />
      <SmallLoader />
    </main>
  )
}
export function Arrow() {
  return <ChevronDown className="caret" size={15} strokeWidth={2.3} />
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
  classes = '',
  footer,
  back,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
  classes?: string
  footer?: ReactNode
  back?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null),
    titleId = useId()
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null,
      previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const el = ref.current!
    const initial = el.querySelector<HTMLElement>('[data-focus]') ?? el
    initial?.focus({ preventScroll: true })
    const focusTrap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        e.preventDefault()
        close.current()
        return
      }
      if (e.key !== 'Tab') return
      const tabs = Array.from(
        el.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href],input:not(:disabled),textarea,select:not(:disabled),[tabindex="0"]',
        ),
      ).filter((x) => x.offsetParent !== null)
      if (e.shiftKey && (tabs[0] === document.activeElement || document.activeElement === el)) {
        e.preventDefault()
        tabs.at(-1)?.focus()
      } else if (!e.shiftKey && tabs.at(-1) === document.activeElement) {
        e.preventDefault()
        tabs[0]?.focus()
      }
    }
    document.addEventListener('keydown', focusTrap, true)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', focusTrap, true)
      was?.focus?.({ preventScroll: true })
    }
  }, [])
  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={titleId}
        className={'modal ' + (wide ? 'wide ' : '') + classes}
      >
        <div className="modal-top">
          {back}
          <h2 id={titleId}>{title}</h2>
          <button onClick={onClose} aria-label="关闭" title="关闭" className="icon close">
            <X size={20} />
          </button>
        </div>
        <div className="modal-content">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
export function CategorySelect({
  value,
  onChange,
  all = '不限菜系',
}: {
  value: Category[]
  onChange: (c: Category[]) => void
  all?: string
}) {
  return (
    <div className="option-wrap">
      <button
        type="button"
        aria-pressed={!value.length}
        className={'option ' + (!value.length ? 'active' : '')}
        onClick={() => onChange([])}
      >
        {all}
      </button>
      {categories.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={value.includes(c)}
          className={'option ' + (value.includes(c) ? 'active' : '')}
          onClick={() => onChange(value.includes(c) ? value.filter((v) => c !== v) : [...value, c])}
        >
          {c}
        </button>
      ))}
    </div>
  )
}
export function ModeSelect({ value, onChange }: { value: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div className="choice-grid">
      {(Object.keys(modeNames) as Mode[]).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          className={'option with-icon ' + (value === mode ? 'active' : '')}
          onClick={() => onChange(mode)}
        >
          <ModeIcon mode={mode} />
          {modeNames[mode]}
        </button>
      ))}
    </div>
  )
}
export function Switch({
  enabled,
  onChange,
  label,
}: {
  enabled: boolean
  onChange: (n: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={label}
      className={'toggle ' + (enabled ? 'enabled' : '')}
      onClick={() => onChange(!enabled)}
    >
      <span />
    </button>
  )
}
export function VoteIcon({ selected }: { selected: boolean }) {
  return selected ? <Check size={16} strokeWidth={2.5} /> : <Plus size={16} strokeWidth={2.5} />
}
