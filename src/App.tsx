import { invitationCode, forgetInvitation } from './platform'
import { SignInPage, GoOnline } from './ui/Access'
import { localLink, deviceOnly } from './platform'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Map,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Heart,
  MapPin,
  MessageCircle,
  Navigation,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  ThumbsUp,
  UserRoundPlus,
  UsersRound,
  Utensils,
  Wallet,
  Vote,
} from 'lucide-react'
import {
  dateLabel,
  modeNames,
  money,
  budgetOf,
  effectiveLow,
  type Choice,
  type Restaurant,
  type State,
} from '../shared/domain'
import { api, NeedsHeliu, type InvitePreview } from './api'
import { useDinner, sorts, type Dinner, type Page } from './useDinner'
import { DinnerMap } from './map/DinnerMap'
import {
  Arrow,
  Avatar,
  BusyPage,
  Faces,
  FoodImage,
  FoodMeta,
  Logo,
  ModeIcon,
  Stars,
  WeatherIcon,
} from './ui/bits'
import { Dialogs, JoinPage } from './ui/Dialogs'

export function App() {
  const [requiresLogin, setNeeds] = useState(false)
  const [boot, setBoot] = useState<State>()
  const [invitation, setInvitation] = useState<InvitePreview>()
  const [err, setErr] = useState('')
  const code = invitationCode()
  function done(data: State) {
    if (code) {
      forgetInvitation()
      history.replaceState(null, '', location.pathname)
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
    setBoot(data)
  }
  async function load(skip = false) {
    setErr('')
    try {
      if (code && !skip) {
        const i = await api.invitation(code)
        if (!i.joined) {
          setInvitation(i)
          return
        }
        done(await api.open(i.preview.id))
      } else done(await api.state())
    } catch (e) {
      if (e instanceof NeedsHeliu) setNeeds(true)
      setErr((e as Error).message)
    }
  }
  useEffect(() => {
    const reset = () => {
      setNeeds(true)
      setBoot(undefined)
      setInvitation(undefined)
    }
    window.addEventListener('dine-signed-out', reset)
    void load()
    return () => window.removeEventListener('dine-signed-out', reset)
  }, [])
  if (requiresLogin) return <SignInPage code={code} />
  if (boot) return <Workspace initial={boot} />
  if (err)
    return (
      <main className="center-page">
        <Logo />
        <p>{err}</p>
        <button className="btn primary" onClick={() => load(!!code)}>
          {code ? '回到我的饭局' : '重新连接'}
        </button>
        {!deviceOnly && (
          <a className="btn ghost" href={localLink}>
            使用单机版
          </a>
        )}
      </main>
    )
  if (invitation && code)
    return <JoinPage invitation={invitation} code={code} done={done} cancel={() => load(true)} />
  return <BusyPage />
}
const nav: { key: Page; title: string }[] = [
  { key: 'home', title: '一起约饭' },
  { key: 'rooms', title: '我的饭局' },
  { key: 'favorites', title: '我的收藏' },
]
function Header({ d }: { d: Dinner }) {
  return (
    <header className="navbar">
      <div className="shell navbar-inner">
        <button className="brand" onClick={() => d.go('home')} title="饭搭岛首页">
          <Logo />
        </button>
        <nav aria-label="主导航">
          {nav.map(({ key, title }) => (
            <button
              key={key}
              aria-current={d.page === key ? 'page' : undefined}
              className={d.page === key ? 'active' : ''}
              onClick={() => d.go(key)}
            >
              {key === 'home' ? (
                <Map size={20} />
              ) : key === 'rooms' ? (
                <UsersRound size={21} />
              ) : (
                <Heart size={20} />
              )}
              {title}
            </button>
          ))}
        </nav>
        <div className="nav-actions">
          <button className="btn primary nav-new" onClick={() => d.show('create')}>
            <Plus size={19} strokeWidth={2.3} />
            发起饭局
          </button>
          <button
            className="chat-trigger icon"
            onClick={() => d.show('chat')}
            title={deviceOnly ? '饭局备忘' : '饭局群聊'}
            aria-label={deviceOnly ? '饭局备忘' : '饭局群聊'}
          >
            <MessageCircle size={23} strokeWidth={1.95} />
            {d.unread > 0 && <span className="red-dot" />}
          </button>
          <span className="separate" />
          <button className="profile-trigger" onClick={() => d.show('profile')} aria-label="个人资料">
            <Avatar index={d.me.avatar} size={36} />
            <span>{d.me.name}</span>
            <Arrow />
          </button>
        </div>
      </div>
    </header>
  )
}
function Heading({ d }: { d: Dinner }) {
  const { room, plan } = d
  const weather = plan?.weather
  return (
    <>
      <section className="island-banner">
        <div className="title-line shell">
          <div className="heading">
            <div className="city-weather">
              <button className="city" onClick={() => d.show('city')}>
                <MapPin size={17} strokeWidth={2.1} />
                {room.city}
                <Arrow />
              </button>
              <button
                className="weather"
                onClick={() => d.show('weather')}
                title={weather?.forecast ? '就餐时段天气预报' : '天气详情'}
              >
                <WeatherIcon data={weather} size={21} />
                {weather ? (
                  <span>
                    {weather.description} {weather.temp}°C
                  </span>
                ) : (
                  <span>{d.loading ? '查询天气' : '查看天气'}</span>
                )}
              </button>
            </div>
            <h1>
              <button
                className="title-button"
                title={d.host ? '编辑饭局' : '查看饭局信息'}
                onClick={() => d.show('edit')}
              >
                {['今晚吃什么？', '晚饭吃什么？', '一起吃午饭', '一起吃早饭'].includes(room.title) ? (
                  <>
                    {room.title.slice(0, 2)}
                    <span>{room.title.slice(2)}</span>
                  </>
                ) : (
                  room.title
                )}
              </button>
            </h1>
          </div>
          <div className="people-actions">
            <button className="participants" onClick={() => d.show('members')} title="查看成员和出发点">
              <Faces users={room.members} size={36} />
              <span>
                <b>{room.members.length}</b> 人<span className="joined-extended">已加入</span>
              </span>
              <Arrow />
            </button>
            <button
              aria-label={deviceOnly ? '代填同行人' : '邀请好友'}
              className="btn invite"
              onClick={() =>
                d.show(deviceOnly && (!!room.final || room.members.length >= 12) ? 'members' : 'invite')
              }
            >
              <UserRoundPlus size={17} strokeWidth={2.15} />
              <span>
                {deviceOnly ? '同行' : '邀请'}
                <span className="invite-extended">{deviceOnly ? '人' : '好友'}</span>
              </span>
            </button>
          </div>
        </div>
      </section>
      {deviceOnly && (
        <div className="shell device-mode">
          <span>单机版 · 仅保存在本机</span>
          <GoOnline />
        </div>
      )}
      {!d.connected && <div className="shell warning-line">连接中断，正在尝试重新同步饭局…</div>}
    </>
  )
}

function Filters({ d }: { d: Dinner }) {
  const { room, my, show } = d
  const budget = budgetOf(room)
  const low = effectiveLow(room.low, budget)
  const day = dateLabel(room.date)
  const fullBudget = money(low, budget)
  const compactBudget =
    low && budget && fullBudget.length > 9
      ? '价格区间'
      : !low && budget
        ? '≤¥' + budget
        : low && !budget
          ? '≥¥' + low
          : fullBudget
  const taste = room.cuisines.length
    ? room.cuisines.length === 1
      ? room.cuisines[0]
      : room.cuisines[0] + '等' + room.cuisines.length + '种'
    : '菜系不限'
  return (
    <div className="filters">
      <button onClick={() => show('time')} title="用餐时间">
        <CalendarDays />
        <span className="filter-full">
          {day} {room.time}
        </span>
        <span className="filter-short">
          {day.replace('月', '/').replace('日', '')} {room.time}
        </span>
        <Arrow />
      </button>
      <button onClick={() => show('budget')} title="人均预算">
        <Wallet />
        <span className="filter-full">
          {!!(low || budget) && <span className="price-prefix">人均 </span>}
          {fullBudget}
        </span>
        <span className="filter-short">{compactBudget}</span>
        <Arrow />
      </button>
      <button onClick={() => show('cuisine')} title="选择菜系">
        <Utensils />
        <span className="filter-full">{taste}</span>
        <span className="filter-short">
          {room.cuisines.length > 1 ? room.cuisines.length + '种菜系' : taste}
        </span>
        <Arrow />
      </button>
      <button
        className="mode-filter"
        onClick={() => show('mode')}
        aria-label="出发点与出行方式"
        title="出行方式和避堵"
      >
        <span className="mode-expanded">
          <ModeIcon mode={my.mode} />
          {modeNames[my.mode]}
          <Arrow />
        </span>
        <SlidersHorizontal size={17} className="mode-compact" />
      </button>
      <button
        className="my-start"
        aria-label={'从' + my.start.name + '出发，修改位置'}
        onClick={() => d.openMember(my)}
        title="更改我的出发点"
      >
        <Navigation />
        <span>{my.start.name}出发</span>
        <Arrow />
      </button>
    </div>
  )
}
function ListHead({ d }: { d: Dinner }) {
  const [menu, setMenu] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    const click = (e: PointerEvent) => {
      if (!anchor.current?.contains(e.target as HTMLElement)) setMenu(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
    }
    document.addEventListener('pointerdown', click)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', click)
      document.removeEventListener('keydown', esc)
    }
  }, [menu])
  if (d.room.final)
    return (
      <div className="list-heading">
        <h2>
          <Check />
          已定店
        </h2>
        <button className="text-button" onClick={() => d.show('final')}>
          查看安排
          <ChevronRight size={16} />
        </button>
      </div>
    )
  return (
    <div className="list-heading">
      <h2>
        <button onClick={() => d.show(d.selected ? 'info' : 'data')} title="查看推荐依据">
          <Stars size={24} />
          AI 推荐餐厅
        </button>
      </h2>
      <div className="list-tools">
        <div className="sort-container" ref={anchor}>
          <button onClick={() => setMenu(!menu)} aria-expanded={menu} className="sort-button">
            {d.sort}
            <Arrow />
          </button>
          {menu && (
            <div className="sort-pop">
              {sorts.map((v) => (
                <button
                  key={v}
                  className={d.sort === v ? 'chosen' : ''}
                  onClick={() => {
                    d.setSort(v)
                    setMenu(false)
                  }}
                >
                  {v}
                  {d.sort === v && <Check size={15} />}
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="separate" />
        <button
          className="shuffle"
          disabled={d.loading}
          onClick={() => d.nextBatch()}
          title={d.totalPages > 1 ? '下一组餐厅' : '重新计算'}
        >
          <RefreshCw size={15} strokeWidth={2.1} className={d.loading ? 'spin' : ''} />
          {d.totalPages > 1 || !d.plan ? '换一批' : '刷新'}
        </button>
      </div>
    </div>
  )
}
function HeartButton({ r, d }: { r: Restaurant; d: Dinner }) {
  const yes = d.inFavorites(r)
  return (
    <button
      className={'heart icon ' + (yes ? 'filled' : '')}
      aria-pressed={yes}
      aria-label={(yes ? '取消收藏' : '收藏') + r.name}
      title={yes ? '取消收藏' : '收藏这家店'}
      onClick={(e) => {
        e.stopPropagation()
        void d.favorite(r)
      }}
    >
      <Heart size={20} fill={yes ? 'currentColor' : 'none'} />
    </button>
  )
}
function RestaurantCard({ d, c, n }: { d: Dinner; c: Choice; n: number }) {
  const r = c.restaurant,
    yes = d.voted(r),
    selected = r.id === d.selected?.restaurant.id
  const voters = d.room.members.filter((m) => d.room.votes[r.id]?.includes(m.id))
  const votersLabel = voters.length ? voters.length + ' 票' : '暂无投票'
  return (
    <article
      className={'restaurant-card' + (selected ? ' selected' : '')}
      onClick={() => d.select(c, selected)}
      aria-label={r.name}
    >
      <button
        className="food-thumb"
        onClick={(e) => {
          e.stopPropagation()
          d.select(c, true)
        }}
        aria-label={'查看' + r.name + '详情'}
      >
        <FoodImage r={r} />
        <span className="rank">{n}</span>
      </button>
      <div className="restaurant-body">
        <div className="card-top">
          <button
            className="card-title"
            title={r.name}
            onClick={(e) => {
              e.stopPropagation()
              d.select(c, true)
            }}
          >
            {r.name}
          </button>
          <HeartButton d={d} r={r} />
        </div>
        <FoodMeta r={r} reviews={d.room.reviews} />
        <button
          className="travel-meta"
          onClick={(e) => {
            e.stopPropagation()
            d.select(c)
            if (selected) d.show('info')
          }}
          title="查看每个人的路程"
        >
          <Clock3 size={15} />
          <span>平均 {c.avg} 分钟</span>
          <span className={'reason ' + (n === 1 ? 'best' : '')}>{c.reason}</span>
        </button>
        <div className="vote-row">
          <button
            className={'voters' + (!voters.length ? ' muted' : '')}
            title="查看投票"
            onClick={(e) => {
              e.stopPropagation()
              d.select(c)
              d.show('ballots')
            }}
          >
            {voters.length > 0 && <Faces size={24} users={voters} max={3} />}
            <span>{votersLabel}</span>
          </button>
          <button
            className={'btn vote-btn' + (yes ? ' voted' : '')}
            disabled={d.busy}
            aria-pressed={yes}
            onClick={(e) => {
              e.stopPropagation()
              void d.vote(r)
            }}
            aria-label={(yes ? '撤回投票' : '投一票') + ' ' + r.name}
          >
            {yes ? <Check size={16} strokeWidth={2.6} /> : <ThumbsUp size={15} strokeWidth={2.15} />}{' '}
            {yes ? '已投票' : '投一票'}
          </button>
        </div>
      </div>
    </article>
  )
}
function Confirmed({ d }: { d: Dinner }) {
  const r = d.room.final!
  return (
    <article className="confirmed">
      <button className="confirmed-image" onClick={() => d.show('detail')}>
        <FoodImage r={r} />
      </button>
      <div>
        <h2>{r.name}</h2>
        <FoodMeta r={r} reviews={d.room.reviews} />
      </div>
      <p>
        <CalendarDays size={18} />
        {dateLabel(d.room.date)} {d.room.time} · {d.room.members.length} 人聚餐
      </p>
      <p>
        <MapPin size={18} />
        {r.city} · {r.area} {r.address}
      </p>
      <button className="btn primary" onClick={() => d.show('final')}>
        查看路线和聚餐安排
        <ChevronRight size={18} />
      </button>
      <button className="btn ghost" onClick={() => d.show('review')}>
        写下用餐评价
      </button>
      {d.host && (
        <button className="text-button" onClick={() => d.show('reopen')}>
          重新开放投票
        </button>
      )}
    </article>
  )
}
function Results({ d }: { d: Dinner }) {
  return (
    <div className="results-body">
      {d.room.final ? (
        <Confirmed d={d} />
      ) : d.planError ? (
        <div className="empty">
          <p>{d.planError}</p>
          <button className="btn outline" onClick={() => d.requestPlan()}>
            再试一次
          </button>
        </div>
      ) : !d.plan && d.loading ? (
        <div className="skeletons">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton" />
          ))}
        </div>
      ) : !d.choices.length ? (
        <div className="empty">
          <Utensils size={36} />
          <h3>暂时没有合适的餐厅</h3>
          <p>可以放宽人均预算、减少菜系限制，或自己提名一家店。</p>
          <div className="empty-actions">
            {d.host && (
              <button
                className="btn outline"
                onClick={() => d.act({ type: 'edit', patch: { low: 0, high: 0, cuisines: [] } })}
              >
                清除筛选
              </button>
            )}
            <button className="btn primary" onClick={() => d.show('newFood')}>
              提名餐厅
            </button>
          </div>
        </div>
      ) : (
        <div
          key={d.batch + ':' + d.sort + ':' + d.room.id}
          className={'restaurant-list' + (d.loading ? ' updating' : '')}
        >
          {d.choices.map((choice, i) => (
            <RestaurantCard key={choice.restaurant.id} n={i + 1} c={choice} d={d} />
          ))}
        </div>
      )}
    </div>
  )
}
function Home({ d }: { d: Dinner }) {
  const checked = d.selected?.trips.filter((t) => t.source === 'amap').length ?? 0
  const source =
    checked === d.room.members.length
      ? '当前餐厅 · 高德路线'
      : checked
        ? '当前餐厅 · 部分行程为估算'
        : d.room.demo && d.selected?.restaurant.source === 'demo'
          ? '示例饭局 · 价格和评分为示例，行程为估算'
          : d.selected?.restaurant.source === 'amap'
            ? '高德餐厅数据 · 行程为估算'
            : '本地餐厅数据 · 行程为估算'
  return (
    <main className="home">
      <Heading d={d} />
      {budgetOf(d.room) > 0 && budgetOf(d.room) < d.room.low && (
        <div className="shell warning-line">
          有饭友的人均上限低于原定预算，已优先推荐 ¥{budgetOf(d.room)} 以内的餐厅。
        </div>
      )}
      <div className="shell workspace">
        <Filters d={d} />
        <ListHead d={d} />
        <DinnerMap
          rain={!!d.plan?.weather?.rain}
          key={d.room.id}
          room={d.room}
          meId={d.me.id}
          choices={d.choices}
          selected={d.selected}
          loading={d.loading}
          onSelect={(c) => d.select(c)}
          onMember={d.openMember}
          onInfo={() => d.show('info')}
          onDetail={() => d.show('detail')}
          onData={() => d.show('data')}
        />
        <Results d={d} />
        <div className="map-notes">
          <button onClick={() => d.show('data')} className="source-note">
            <i />
            {d.plan?.notice || source}
            <ChevronRight size={14} />
          </button>
          <button className="refresh" disabled={d.loading} onClick={() => d.requestPlan(true)}>
            <RefreshCw size={13} className={d.loading ? 'spin' : ''} />
            更新路线
          </button>
        </div>
        {!d.room.final && (
          <div className="list-more">
            <button onClick={() => d.show('newFood')}>
              <Plus size={16} />
              提名餐厅
            </button>
            <button onClick={() => d.show('ballots')}>
              <Vote size={16} />
              查看投票
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </main>
  )
}
function Library({ d }: { d: Dinner }) {
  const favorites = d.page === 'favorites'
  return (
    <main className="shell library">
      <div className="title-line">
        <div className="heading">
          <h1>{favorites ? '我的收藏' : '我的饭局'}</h1>
          <span className="count">{favorites ? d.state.favorites.length : d.state.rooms.length}</span>
        </div>
        <button className="text-button" onClick={() => d.go('home')}>
          <ArrowLeft size={17} />
          回到饭局
        </button>
      </div>
      {favorites ? (
        d.state.favorites.length ? (
          <div className="favorites-grid">
            {d.state.favorites.map((r) => (
              <article key={r.id} className="favorite-row">
                <button
                  className="favorite-open"
                  onClick={() => {
                    d.selectFav(r)
                    d.show('favoriteInfo')
                  }}
                >
                  <FoodImage r={r} />
                  <div>
                    <h3>{r.name}</h3>
                    <FoodMeta r={r} />
                    <p>
                      {r.city} · {r.area}
                    </p>
                  </div>
                </button>
                <HeartButton r={r} d={d} />
              </article>
            ))}
          </div>
        ) : (
          <div className="empty big">
            <Heart size={38} />
            <h2>还没有收藏的餐厅</h2>
            <p>点餐厅旁边的爱心，留给下次聚餐。</p>
            <button className="btn primary" onClick={() => d.go('home')}>
              去选餐厅
            </button>
          </div>
        )
      ) : (
        <div className="room-stack">
          {d.state.rooms.map((room) => (
            <button className="room-row" key={room.id} onClick={() => d.enter(room.id)}>
              <div className="room-day">
                <b>{room.date.slice(5).replace('-', '/')}</b>
                <span>{room.time}</span>
              </div>
              <div className="room-description">
                <h3>
                  {room.title}
                  {room.demo && <span className="tag">示例</span>}
                </h3>
                <p>
                  {room.city} · {room.count} 人 · {room.final || '正在选餐厅'}
                </p>
              </div>
              <div className="room-members">
                <div className="faces">
                  {room.avatars.slice(0, 4).map((i, j) => (
                    <Avatar index={i} size={33} key={j} />
                  ))}
                </div>
              </div>
              <span className={'room-label ' + (room.final ? 'fixed' : '')}>
                {room.final ? '已定店' : '投票中'}
              </span>
              <ChevronRight size={19} />
            </button>
          ))}
          <button className="create-extra" onClick={() => d.show('create')}>
            <Plus size={19} />
            发起新饭局
          </button>
        </div>
      )}
    </main>
  )
}
function Workspace({ initial }: { initial: State }) {
  const d = useDinner(initial)
  return (
    <>
      <Header d={d} />
      {d.page === 'home' ? <Home d={d} /> : <Library d={d} />}
      <Dialogs d={d} />
      {d.toast && (
        <div className="toast" role="status" onClick={() => d.notify('')}>
          {d.toast}
        </div>
      )}
    </>
  )
}
