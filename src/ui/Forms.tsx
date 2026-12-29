import { AccessRows } from './Access'
import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  MapPin,
  MapPinned,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { cities, cityByName } from '../../shared/cities'
import {
  avatarOrder,
  nextDinner,
  defaultMealTitle,
  dateInChina,
  dateLabel,
  money,
  type Member,
  type Place,
  type Preferences,
  type State,
} from '../../shared/domain'
import { positionFor } from '../position'
import { deviceOnly } from '../platform'
import { api, type InvitePreview, type MemberSettings, type Profile } from '../api'
import type { Dinner } from '../useDinner'
import { Avatar, CategorySelect, Logo, Modal, ModeSelect, SmallLoader, Switch } from './bits'
import { PickMap } from '../map/PickMap'

export function Field({ label, tip, children }: { label: string; tip?: string; children: ReactNode }) {
  return (
    <section className="field">
      <div className="field-title">
        <strong>{label}</strong>
        {tip && <small>{tip}</small>}
      </div>
      {children}
    </section>
  )
}
export function Intro({ children }: { children: ReactNode }) {
  return <p className="intro">{children}</p>
}
export function Back({ onClick }: { onClick: () => void }) {
  return (
    <button className="icon back" aria-label="返回" onClick={onClick}>
      <ChevronLeft size={20} />
    </button>
  )
}
export function Primary({
  children,
  disabled = false,
  busy = false,
  onClick,
}: {
  children: ReactNode
  disabled?: boolean
  busy?: boolean
  onClick: () => void
}) {
  return (
    <button type="button" className="btn primary" onClick={onClick} disabled={busy || disabled}>
      {busy ? <SmallLoader /> : null}
      {children}
    </button>
  )
}
export function ProfileFields({
  value,
  onChange,
  all = false,
}: {
  value: Profile
  onChange: (v: Profile) => void
  all?: boolean
}) {
  const [choose, show] = useState(all)
  return (
    <div className="profile-fields">
      <div className="inline">
        <button
          type="button"
          title="换头像"
          className="avatar-picker"
          onClick={() => show(!choose)}
          aria-label="选择头像"
        >
          <Avatar index={value.avatar} size={46} />
          <span>换</span>
        </button>
        <input
          aria-label="昵称"
          maxLength={14}
          className="input"
          placeholder="你的昵称"
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </div>
      {choose && (
        <div className="avatars-picker">
          {avatarOrder.map((i, order) => (
            <button
              type="button"
              key={i}
              aria-label={'头像 ' + (order + 1)}
              aria-pressed={i === value.avatar}
              className={i === value.avatar ? 'selected' : ''}
              onClick={() => {
                onChange({ ...value, avatar: i })
                if (!all) show(false)
              }}
            >
              <Avatar index={i} size={38} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function CityOptions({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="choice-grid cities">
      {cities.map((c) => (
        <button
          type="button"
          className={'option ' + (value === c.name ? 'active' : '')}
          key={c.name}
          aria-pressed={value === c.name}
          onClick={() => onChange(c.name)}
        >
          {c.name}
        </button>
      ))}
    </div>
  )
}
type MealTime = Pick<Preferences, 'date' | 'time'>
function TimeFields({
  value: v,
  onChange: set,
  compact = false,
}: {
  value: MealTime
  onChange: (p: MealTime) => void
  compact?: boolean
}) {
  return (
    <div className="time-fields">
      <div className="inline">
        <input
          type="date"
          className="input"
          aria-label="用餐日期"
          value={v.date}
          min={dateInChina()}
          max={dateInChina(90)}
          onChange={(e) => set({ ...v, date: e.target.value })}
        />
        <input
          type="time"
          className="input"
          aria-label="用餐时间"
          value={v.time}
          onChange={(e) => set({ ...v, time: e.target.value })}
        />
      </div>
      {!compact && (
        <>
          <div className="option-wrap">
            {[0, 1, 2].map((n) => (
              <button
                type="button"
                key={n}
                className={'option ' + (v.date === dateInChina(n) ? 'active' : '')}
                onClick={() => set({ ...v, date: dateInChina(n) })}
              >
                {dateLabel(dateInChina(n))}
              </button>
            ))}
          </div>
          <div className="option-wrap">
            {['12:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30'].map((t) => (
              <button
                type="button"
                key={t}
                className={'option ' + (v.time === t ? 'active' : '')}
                onClick={() => set({ ...v, time: t })}
              >
                {t}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
type Price = Pick<Preferences, 'low' | 'high'>
function BudgetFields({
  value: v,
  onChange: set,
  compact = false,
}: {
  value: Price
  onChange: (q: Price) => void
  compact?: boolean
}) {
  const presets = [
    [0, 0],
    [0, 50],
    [50, 100],
    [80, 150],
    [100, 200],
    [150, 300],
    [300, 0],
  ]
  return (
    <>
      {!compact && (
        <div className="option-wrap price-options">
          {presets.map(([low, high]) => (
            <button
              type="button"
              key={low + '-' + high}
              onClick={() => set({ low, high })}
              className={'option ' + (v.high === high && v.low === low ? 'active' : '')}
            >
              {money(low, high)}
            </button>
          ))}
        </div>
      )}
      <div className="inline price-inputs">
        <label className="money-input">
          ¥
          <input
            aria-label="最低人均"
            type="number"
            min={0}
            max={10000}
            inputMode="numeric"
            value={v.low || ''}
            placeholder="不限下限"
            onChange={(e) => set({ ...v, low: amount(e.target.value) })}
          />
        </label>
        <span className="dash">—</span>
        <label className="money-input">
          ¥
          <input
            aria-label="最高人均"
            type="number"
            min={0}
            max={10000}
            inputMode="numeric"
            value={v.high || ''}
            placeholder="不限上限"
            onChange={(e) => set({ ...v, high: amount(e.target.value) })}
          />
        </label>
      </div>
      {v.low > v.high && v.high > 0 && <p className="error">预算下限不能高于上限</p>}
    </>
  )
}
export const amount = (s: string) => Math.min(10000, Math.max(0, Math.round(Number(s) || 0)))
export function PriceLimit({ limit, set }: { limit: number; set: (value: number) => void }) {
  return (
    <label className="money-input">
      ¥
      <input
        type="number"
        min={0}
        max={10000}
        aria-label="个人预算上限"
        inputMode="numeric"
        value={limit || ''}
        onChange={(e) => set(amount(e.target.value))}
        placeholder="跟随饭局预算"
      />
      <span>/人</span>
    </label>
  )
}
export function AvoidTraffic({ enabled, change }: { enabled: boolean; change: (n: boolean) => void }) {
  return (
    <div className="toggle-line">
      <div>
        <b>尽量避开拥堵</b>
        <p>为驾车成员优先考虑更顺畅的路线</p>
      </div>
      <Switch label="尽量避开拥堵" enabled={enabled} onChange={change} />
    </div>
  )
}

export function PlacePicker({
  city,
  value,
  onChange,
  autoOpen = false,
  forFood = false,
  own = true,
}: {
  city: string
  value: Place | null
  onChange: (p: Place) => void
  autoOpen?: boolean
  forFood?: boolean
  own?: boolean
}) {
  const [expanded, setExpanded] = useState(autoOpen || !value)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [waiting, setWaiting] = useState(false)
  const [accuracy, setAccuracy] = useState('')
  const [locating, setLocating] = useState(false)
  const [err, setErr] = useState('')
  const [map, showMap] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const cityInfo = cityByName(city)
  const locationRequest = useRef(0)
  useEffect(() => {
    if (!expanded || !query.trim()) {
      setWaiting(false)
      setResults([])
      return
    }
    let abort = false
    setWaiting(true)
    const timer = setTimeout(() => {
      api
        .places(city, query.trim())
        .then((list) => {
          if (!abort) setResults(list)
        })
        .catch(() => {
          if (!abort) setErr('搜索暂时不可用，请选择附近地标')
        })
        .finally(() => {
          if (!abort) setWaiting(false)
        })
    }, 220)
    return () => {
      abort = true
      clearTimeout(timer)
    }
  }, [city, query, expanded])
  useEffect(
    () => () => {
      locationRequest.current++
    },
    [city],
  )
  function cancelFix() {
    locationRequest.current++
    setLocating(false)
    setAccuracy('')
  }
  function choose(p: Place) {
    setAccuracy('')
    locationRequest.current++
    onChange(p)
    setErr('')
    setExpanded(false)
    setQuery('')
    showMap(false)
    setLocating(false)
  }
  async function locate() {
    setErr('')
    setAccuracy('')
    const request = ++locationRequest.current
    setLocating(true)
    try {
      const result = await positionFor(city)
      if (request !== locationRequest.current) return
      choose(result.place)
      setAccuracy(result.notice)
    } catch (error) {
      if (request === locationRequest.current) setErr((error as Error).message)
    } finally {
      if (request === locationRequest.current) setLocating(false)
    }
  }
  return (
    <div className="place-picker">
      {value && !expanded ? (
        <button
          type="button"
          className="input current-position"
          onClick={() => {
            cancelFix()
            setExpanded(true)
            setTimeout(() => searchRef.current?.focus(), 50)
          }}
        >
          <MapPin size={17} />
          <b>{value.name}</b>
          <span>更改</span>
          <ChevronRight size={15} />
        </button>
      ) : (
        <>
          {value && (
            <button className="keep-place" type="button" onClick={() => choose(value)}>
              <Check size={15} />
              当前选择 · {value.name}
              <ChevronRight size={15} />
            </button>
          )}
          <div className="place-search input">
            <Search size={17} />
            <input
              ref={searchRef}
              placeholder={'搜索' + city + '的地铁站、商圈或地标'}
              aria-label="搜索地点"
              value={query}
              maxLength={60}
              onChange={(e) => {
                cancelFix()
                setQuery(e.target.value)
                setErr('')
                showMap(false)
              }}
            />
            {query && (
              <button type="button" aria-label="清空关键词" onClick={() => setQuery('')}>
                <X size={15} />
              </button>
            )}
          </div>
          <div className="place-tools">
            {!forFood && own && (
              <button type="button" onClick={locating ? cancelFix : locate}>
                {locating ? <SmallLoader /> : <LocateFixed size={16} />}
                {locating ? '取消定位' : '使用手机定位'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                cancelFix()
                setErr('')
                showMap(!map)
              }}
            >
              <MapPinned size={16} />
              {map ? '返回地标选择' : '地图选点'}
            </button>
          </div>
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          {map ? (
            <PickMap city={city} initial={value ?? cityInfo.center} onSelect={choose} />
          ) : query.trim() ? (
            <div className="place-results">
              {waiting ? (
                <div className="waiting">
                  <SmallLoader />
                  正在查找
                </div>
              ) : results.length ? (
                results.map((p, i) => (
                  <button key={p.name + i} type="button" onClick={() => choose(p)}>
                    <MapPin size={15} />
                    {p.name}
                  </button>
                ))
              ) : (
                <p className="hint">没有找到该地点。试试更短的关键词，或用地图选点。</p>
              )}
            </div>
          ) : (
            <div className="option-wrap compact">
              {cityInfo.places.slice(0, 12).map((p) => (
                <button
                  type="button"
                  key={p.name}
                  onClick={() => choose(p)}
                  className={'option ' + (value?.name === p.name ? 'active' : '')}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {accuracy && (
        <p role="status" className="fix-details">
          {accuracy}
        </p>
      )}
      {!forFood && (
        <p className="privacy">
          <ShieldCheck size={14} />
          {!own
            ? '请征得朋友同意，优先选择公共地标。'
            : deviceOnly
              ? '出发点仅保存在这台设备。定位坐标四舍五入到小数点后三位。'
              : '仅在保存后向本局成员共享出发点，定位坐标取整到约百米网格。'}
        </p>
      )}
    </div>
  )
}

export function MemberFields({
  city,
  value: v,
  set,
  open = false,
  extra = true,
  own = true,
  chooseStart,
}: {
  city: string
  value: MemberSettings
  set: (q: MemberSettings) => void
  open?: boolean
  extra?: boolean
  own?: boolean
  chooseStart?: () => void
}) {
  return (
    <>
      <Field label="出发地点" tip={chooseStart ? city + ' · 请选择' : city}>
        <PlacePicker
          city={city}
          value={chooseStart ? null : v.start}
          onChange={(start) => {
            set({ ...v, start })
            chooseStart?.()
          }}
          autoOpen={open}
          own={own}
        />
      </Field>
      <Field label="出行方式">
        <ModeSelect value={v.mode} onChange={(mode) => set({ ...v, mode })} />
      </Field>
      {extra && (
        <>
          <Field label="我的人均上限" tip="可选">
            <PriceLimit limit={v.limit} set={(limit) => set({ ...v, limit })} />
          </Field>
          <Field label="我想吃" tip="可多选">
            <CategorySelect value={v.tastes} onChange={(tastes) => set({ ...v, tastes })} all="都可以" />
          </Field>
        </>
      )}
    </>
  )
}
export const memberValues = ({ start, mode, limit, tastes }: Member): MemberSettings => ({
  start,
  mode,
  limit,
  tastes,
})
function starting(city: string): MemberSettings {
  return { start: cityByName(city).center, mode: 'drive', limit: 0, tastes: [] }
}
function validTime(p: MealTime) {
  return Boolean(p.date && p.date >= dateInChina() && p.date <= dateInChina(90) && p.time)
}
function invalidPast(p: MealTime) {
  return !validTime(p) || Date.parse(p.date + 'T' + p.time + ':00+08:00') < Date.now() - 60000
}
export function Companion({ d }: { d: Dinner }) {
  const [member, setMember] = useState(starting(d.room.city))
  const [profile, setProfile] = useState<Profile>({
    avatar: avatarOrder[(d.room.members.length + 1) % avatarOrder.length],
    name: '',
  })
  const [chosen, choose] = useState(false)
  return (
    <Modal
      title="代填同行人"
      onClose={d.close}
      back={<Back onClick={() => d.show('members')} />}
      footer={
        <Primary
          disabled={!profile.name.trim() || !chosen}
          busy={d.busy}
          onClick={() => void d.act({ type: 'companion', profile, member }, 'members', '已加入选址计算')}
        >
          加入选址
        </Primary>
      }
    >
      <Intro>对方暂时不方便加入时，可以代填出发点和预算。代填成员计入路程，不能代替他们投票。</Intro>
      <Field label="饭友昵称">
        <ProfileFields value={profile} onChange={setProfile} />
      </Field>
      <MemberFields
        city={d.room.city}
        value={member}
        own={false}
        set={setMember}
        chooseStart={chosen ? undefined : () => choose(true)}
      />
    </Modal>
  )
}
export function CreateDialog({ d }: { d: Dinner }) {
  const [step, setStep] = useState(0)
  const [prefs, setPrefs] = useState<Preferences>({
    title: '',
    city: d.room.city,
    ...nextDinner(),
    low: 0,
    high: 150,
    cuisines: [],
    avoid: true,
  })
  const [profile, setProfile] = useState<Profile>(d.me)
  const [member, setMember] = useState<MemberSettings>(
    d.room.demo ? starting(prefs.city) : memberValues(d.my),
  )
  const [chosen, setChosen] = useState(false)
  const patch = (q: Partial<Preferences>) => setPrefs({ ...prefs, ...q })
  const invalid = invalidPast(prefs) || !!(prefs.high && prefs.low > prefs.high)
  const submit = async () => {
    if (!step) {
      setStep(1)
      return
    }
    if (!chosen) return
    const title = prefs.title.trim() || defaultMealTitle(prefs)
    if (
      await d.apply(
        () => api.create({ prefs: { ...prefs, title }, profile, member }),
        deviceOnly ? 'companion' : 'invite',
      )
    ) {
      d.go('home')
      d.setSort('智能排序')
      d.show('invite')
    }
  }
  return (
    <Modal
      key={step}
      title={step ? '设置我的出发点' : '发起饭局'}
      onClose={d.close}
      back={step ? <Back onClick={() => setStep(0)} /> : null}
      footer={
        <>
          <span className="step-count">第 {step + 1} 步，共 2 步</span>
          <Primary
            onClick={submit}
            busy={d.busy}
            disabled={step ? !profile.name.trim() || !chosen : invalid}
          >
            {step ? '创建并邀请好友' : '下一步'}
            <ChevronRight size={17} />
          </Primary>
        </>
      }
    >
      {step ? (
        <>
          <Field label="饭局昵称">
            <ProfileFields value={profile} onChange={setProfile} />
          </Field>
          <MemberFields
            city={prefs.city}
            value={member}
            set={setMember}
            chooseStart={chosen ? undefined : () => setChosen(true)}
            open={!chosen}
            extra={false}
          />
          <AvoidTraffic enabled={prefs.avoid} change={(avoid) => patch({ avoid })} />
        </>
      ) : (
        <>
          <Field label="饭局名称">
            <input
              className="input"
              aria-label="饭局名称"
              maxLength={28}
              placeholder={defaultMealTitle(prefs)}
              value={prefs.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </Field>
          <Field label="所在城市">
            <select
              className="input"
              aria-label="所在城市"
              value={prefs.city}
              onChange={(e) => {
                patch({ city: e.target.value })
                setMember(starting(e.target.value))
                setChosen(false)
              }}
            >
              {cities.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="用餐时间">
            <TimeFields value={{ time: prefs.time, date: prefs.date }} onChange={patch} compact />
            {invalidPast(prefs) && <p className="error">请选择未来 90 天内的用餐时间</p>}
          </Field>
          <Field label="人均预算" tip="留空表示不限">
            <BudgetFields value={{ low: prefs.low, high: prefs.high }} onChange={patch} compact />
          </Field>
          <Field label="想吃的菜系" tip="可多选">
            <CategorySelect value={prefs.cuisines} onChange={(cuisines) => patch({ cuisines })} />
          </Field>
        </>
      )}
    </Modal>
  )
}
export function JoinPage({
  invitation: { preview: r, me },
  code,
  done,
  cancel,
}: {
  invitation: InvitePreview
  code: string
  done: (data: State) => void
  cancel: () => void
}) {
  const [member, setMember] = useState<MemberSettings>(starting(r.city))
  const [chosen, setChosen] = useState(false)
  const [profile, setProfile] = useState<Profile>(me.name === '新饭友' ? { ...me, name: '' } : me)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const join = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !profile.name.trim() || !chosen) return
    setBusy(true)
    try {
      done(await api.join({ invite: code, profile, member }))
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <main className="join-page">
      <Logo />
      <form className="join-card" onSubmit={join}>
        <div className="join-top">
          <span>{r.hostName} 邀请你一起约饭</span>
          <h1>{r.title}</h1>
          <p>
            {r.city} · {dateLabel(r.date)} {r.time} · {money(r.low, r.high)} · 已有 {r.count} 人
          </p>
          {r.demo && <small>示例饭局含虚拟成员，店铺评分与价格仅供体验。</small>}
        </div>
        <Field label="你的昵称">
          <ProfileFields value={profile} onChange={setProfile} />
        </Field>
        <MemberFields
          city={r.city}
          value={member}
          set={setMember}
          chooseStart={chosen ? undefined : () => setChosen(true)}
          open
        />
        {error && <p className="error">{error}</p>}
        <button
          className="btn primary join-submit"
          type="submit"
          disabled={busy || !profile.name.trim() || !chosen}
        >
          {busy ? <SmallLoader /> : null}加入饭局
        </button>
        <button type="button" className="join-cancel" onClick={cancel}>
          暂不加入
        </button>
      </form>
    </main>
  )
}

const settingsNames = {
  profile: '个人资料',
  edit: '饭局信息',
  time: '用餐时间',
  budget: '人均预算',
  cuisine: '选择菜系',
  mode: '出发点与出行方式',
  start: '出发设置',
  city: '切换城市',
}
export type SettingsKey = keyof typeof settingsNames
export function Settings({ d, kind }: { d: Dinner; kind: SettingsKey }) {
  const { room, my, me, selectedMember } = d
  const subject = kind === 'start' ? selectedMember : my
  const [member, setMember] = useState(memberValues(subject))
  const [profile, setProfile] = useState<Profile>(me)
  const [patch, update] = useState<Partial<Preferences>>({})
  const prefs = { ...room, ...patch }
  const set = (q: Partial<Preferences>) => update((prev) => ({ ...prev, ...q }))
  const shared = d.host && !room.final
  const canSwitch = shared && !room.members.some((m) => m.id !== me.id && (!m.sample || m.companion))
  const canEdit =
    (kind === 'city' ? canSwitch : shared) ||
    kind === 'profile' ||
    kind === 'mode' ||
    kind === 'start' ||
    (!room.final && ['budget', 'cuisine'].includes(kind))
  const title =
    kind === 'start'
      ? subject.id === me.id
        ? '我的出发设置'
        : subject.name + '的出发设置'
      : settingsNames[kind]
  const invalid =
    (kind === 'profile' && !profile.name.trim()) ||
    (kind === 'budget' && !!prefs.high && prefs.high < prefs.low) ||
    (kind === 'time' && invalidPast(prefs)) ||
    (kind === 'edit' && !prefs.title.trim())
  const onSave = async () => {
    if (!canEdit) {
      d.close()
      return
    }
    if (kind === 'profile') return void d.apply(() => api.profile(room.id, profile), null, '个人资料已更新')
    if (kind === 'start' || kind === 'mode' || (!shared && (kind === 'budget' || kind === 'cuisine'))) {
      if (kind === 'mode' && d.host && !room.final && prefs.avoid !== room.avoid) {
        const ok = await d.act({ type: 'edit', patch: { avoid: prefs.avoid } }, false)
        if (!ok) return
      }
      await d.act(
        { type: 'start', target: subject.id, member },
        null,
        kind === 'mode' || kind === 'start' ? '已更新出发设置' : '偏好已更新',
      )
      return
    }
    await d.act({ type: 'edit', patch }, null, kind === 'city' ? '已切换到' + prefs.city : '已更新饭局')
  }
  const leave = !d.host && kind === 'edit'
  return (
    <Modal
      onClose={d.close}
      title={title}
      footer={
        <>
          {leave && (
            <button className="text-button" onClick={() => d.show('leave')}>
              退出饭局
            </button>
          )}
          {kind === 'profile' && (
            <button className="text-button plain" onClick={() => d.show('data')}>
              数据与隐私
            </button>
          )}
          {kind === 'city' && !canSwitch ? (
            <Primary onClick={() => d.show('create')}>发起新饭局</Primary>
          ) : (
            <Primary disabled={invalid && canEdit} busy={d.busy} onClick={onSave}>
              {!canEdit ? '知道了' : kind === 'city' ? '切换城市' : '保存'}
            </Primary>
          )}
        </>
      }
    >
      {kind === 'profile' && (
        <>
          <Field label="昵称和头像">
            <ProfileFields value={profile} onChange={setProfile} all />
          </Field>
          <AccessRows d={d} />
        </>
      )}
      {kind === 'edit' && (
        <>
          <Field label="饭局名称">
            {shared ? (
              <input
                className="input"
                maxLength={28}
                value={prefs.title}
                onChange={(e) => set({ title: e.target.value })}
              />
            ) : (
              <p>{room.title}</p>
            )}
          </Field>
          <div className="settings-summary">
            <p>
              所在城市<b>{room.city}</b>
            </p>
            <p>
              聚餐时间
              <b>
                {room.date} {room.time}
              </b>
            </p>
            <p>
              人均预算<b>{money(room.low, room.high)}</b>
            </p>
            <p>
              成员人数<b>{room.members.length} 人</b>
            </p>
            <p>
              发起人<b>{room.members[0].name}</b>
            </p>
          </div>
          {room.demo && (
            <Intro>这是可互动的示例饭局，包含虚拟饭友和示例评分。发起新饭局可和真实好友单独组局。</Intro>
          )}
          <button className="full-link" onClick={() => d.show('members')}>
            查看饭友和出发点
            <ChevronRight size={17} />
          </button>
          {room.demo && (
            <button className="full-link" onClick={() => d.show('create')}>
              发起自己的饭局
              <ChevronRight size={17} />
            </button>
          )}
        </>
      )}
      {kind === 'city' && (
        <>
          {canSwitch ? (
            <>
              <CityOptions value={prefs.city} onChange={(city) => set({ city })} />
              {prefs.city !== room.city && (
                <p className="hint">
                  切换后会重置本局的出发点、提名、投票和聊天记录。要保留当前饭局，可以发起新饭局。
                </p>
              )}
            </>
          ) : (
            <Intro>本次聚餐地点在{room.city}。已加入真实好友或已经定店时，需要新建饭局才能更换城市。</Intro>
          )}
        </>
      )}
      {kind === 'time' &&
        (shared ? (
          <>
            <Field label="日期和时间" tip="北京时间">
              <TimeFields value={{ date: prefs.date, time: prefs.time }} onChange={set} />
            </Field>
            {invalidPast(prefs) ? (
              <p className="error">请选择未来 90 天内的用餐时间</p>
            ) : (
              <Intro>用餐日期和时间会同步给所有饭友。近期天气预报将用于推荐。</Intro>
            )}
          </>
        ) : (
          <Intro>
            聚餐时间为 {room.date} {room.time}，由发起人设置。
            {room.final ? '本局已定店。' : '如需调整，可以在饭局群聊里商量。'}
          </Intro>
        ))}
      {kind === 'budget' &&
        (shared ? (
          <>
            <Field label="每人预计花费" tip="单位为元">
              <BudgetFields value={{ low: prefs.low, high: prefs.high }} onChange={set} />
            </Field>
            <Intro>有人设置个人上限时，会优先照顾最低上限。没有人均价格的餐厅将标注“价格待确认”。</Intro>
            {my.limit > 0 && (
              <button className="full-link" onClick={() => d.openMember(my)}>
                我的个人上限为 ¥{my.limit}
                <ChevronRight size={16} />
              </button>
            )}
          </>
        ) : (
          <>
            <Intro>
              本局人均预算为 {money(room.low, room.high)}。
              {room.final ? '饭局已定店。' : '可以设置自己能接受的最高人均。'}
            </Intro>
            {!room.final && (
              <Field label="我的人均上限">
                <PriceLimit limit={member.limit} set={(limit) => setMember({ ...member, limit })} />
              </Field>
            )}
          </>
        ))}
      {kind === 'cuisine' &&
        (shared ? (
          <>
            <Field label="这次想吃什么？" tip="可多选">
              <CategorySelect value={prefs.cuisines} onChange={(cuisines) => set({ cuisines })} />
            </Field>
            <Intro>只推荐所选菜系，选择「不限菜系」会综合大家的个人口味。</Intro>
          </>
        ) : (
          <>
            <Intro>
              本局菜系为{room.cuisines.join('、') || '不限'}。
              {room.final ? '本局已定店。' : '告诉大家你想吃什么，推荐会考虑你的偏好。'}
            </Intro>
            {!room.final && (
              <CategorySelect
                value={member.tastes}
                onChange={(tastes) => setMember({ ...member, tastes })}
                all="都可以"
              />
            )}
          </>
        ))}
      {(kind === 'start' || kind === 'mode') && (
        <>
          <MemberFields
            city={room.city}
            value={member}
            own={subject.id === me.id}
            set={setMember}
            open={kind === 'start'}
            extra={kind === 'start' && !room.final}
          />
          {kind === 'mode' && shared && (
            <AvoidTraffic enabled={prefs.avoid} change={(avoid) => set({ avoid })} />
          )}
          {kind === 'mode' && !shared && (
            <Intro>当前驾车偏好为{room.avoid ? '尽量避开拥堵' : '综合推荐'}，由发起人设置。</Intro>
          )}
          {kind === 'mode' && !room.final && (
            <button className="full-link" onClick={() => d.openMember(my)}>
              个人预算和菜系偏好
              <ChevronRight size={17} />
            </button>
          )}
        </>
      )}
    </Modal>
  )
}
