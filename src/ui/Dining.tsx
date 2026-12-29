import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Heart,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Star,
  ThumbsUp,
} from 'lucide-react'
import {
  budgetOf,
  categories,
  dateLabel,
  effectiveLow,
  feedback,
  modeNames,
  photoFor,
  shortName,
  type Category,
  type Choice,
  type Place,
  type Restaurant,
  type Trip,
} from '../../shared/domain'
import { navigation } from '../../shared/geo'
import type { Dinner } from '../useDinner'
import { api } from '../api'
import { deviceOnly } from '../platform'
import {
  Avatar,
  Faces,
  FoodImage,
  FoodMeta,
  Modal,
  ModeIcon,
  SmallLoader,
  Stars,
  WeatherIcon,
} from './bits'
import { amount, Back, Field, Intro, PlacePicker, Primary } from './Forms'
import { copyValue } from './Community'

function depart(time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number)
  const n = h * 60 + m - minutes
  const t = ((n % 1440) + 1440) % 1440
  return (
    (n < 0 ? '前一天 ' : '') +
    String(Math.floor(t / 60)).padStart(2, '0') +
    ':' +
    String(t % 60).padStart(2, '0')
  )
}
function journeyFrom(t: Trip) {
  if (t.source === 'amap' && t.segments?.length) {
    const statuses = t.segments.map((s) => s.status)
    if (statuses.some((s) => s.includes('拥堵'))) return '高德 · 有拥堵'
    if (statuses.includes('缓行')) return '高德 · 缓行'
    if (statuses.every((s) => s === '畅通')) return '高德 · 畅通'
  }
  return t.source === 'amap' ? '高德路线' : t.source === 'network' ? '路网估算' : '距离估算'
}
export function Trips({ d, c }: { d: Dinner; c: Choice }) {
  return (
    <div className="trip-list">
      {d.room.members.map((m) => {
        const t = c.trips.find((t) => t.userId === m.id)
        if (!t) return null
        return (
          <div className="trip" key={m.id}>
            <Avatar index={m.avatar} size={37} />
            <div className="trip-name">
              <b>{d.me.id === m.id ? '我' : m.name}</b>
              <small>{m.start.name}</small>
            </div>
            <div className="trip-mode">
              <span>
                <ModeIcon mode={t.mode} size={15} />
                {modeNames[t.mode]} · {t.km.toFixed(1)} 公里
              </span>
              <small>{journeyFrom(t)}</small>
            </div>
            <div className="trip-time">
              <strong>{t.minutes} 分钟</strong>
              <small>{depart(d.room.time, t.minutes)} 出发</small>
            </div>
          </div>
        )
      })}
    </div>
  )
}
function FoodHeading({ d, r }: { d: Dinner; r: Restaurant }) {
  const saved = d.inFavorites(r)
  const { entries, localPrice } = feedback(d.room.reviews, r)
  return (
    <div className="food-heading">
      <FoodImage r={r} />
      <div>
        <h3>{r.name}</h3>
        <FoodMeta r={r} reviews={d.room.reviews} />
        {entries.length > 0 && (
          <span className="review-average">
            本局 {entries.length} 人评分
            {r.rating
              ? ' · ' + (r.source === 'demo' ? '示例' : '门店') + '评分 ' + r.rating.toFixed(1)
              : ''}
            {localPrice ? ' · 饭友人均约 ¥' + localPrice : ''}
          </span>
        )}
        <p className="place-address">
          <MapPin size={15} />
          {r.city} · {r.area}
          {r.address && r.address !== r.area ? ' · ' + r.address : ''}
        </p>
        {r.openHours && (
          <p>
            <Clock3 size={14} />
            {r.openHours}
          </p>
        )}
      </div>
      <button
        className={'icon heart ' + (saved ? 'filled' : '')}
        aria-label={saved ? '取消收藏' : '收藏'}
        onClick={() => d.favorite(r)}
      >
        <Heart size={20} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}
function Directions({ d, r }: { d: Dinner; r: Restaurant }) {
  return (
    <a
      className="btn primary"
      target="_blank"
      rel="noreferrer noopener"
      href={navigation(r, d.my.mode, r.city === d.room.city ? d.my.start : undefined)}
    >
      <Navigation size={16} />
      高德地图导航
      <ArrowUpRight size={14} />
    </a>
  )
}
function detailSource(r: Restaurant) {
  if (r.source === 'demo') return '本店为示例，菜品、评分和价格仅供体验。请在出发前核实门店信息。'
  if (r.source === 'amap') return '餐厅资料由高德提供，图片为菜系示意图。价格和营业信息以门店为准。'
  if (r.source === 'custom') return '饭友提名的餐厅，图片为菜系示意图。位置和价格由提名人填写。'
  return '来自 OpenStreetMap 的地点，图片为菜系示意图。请核实门店位置、价格与营业状态。'
}
function Ratings({ d, r }: { d: Dinner; r: Restaurant }) {
  const reviews = d.room.reviews.filter((v) => v.restaurantId === r.id)
  const mine = reviews.some((v) => v.user.id === d.me.id)
  return (
    <section className="reviews">
      <div className="row-title">
        <strong>饭友评价</strong>
        <button className="text-button" onClick={() => d.show('review')}>
          {mine ? '修改评价' : d.room.final ? '写评价' : '我吃过，写评价'}
        </button>
      </div>
      {reviews.length ? (
        reviews.map((v) => (
          <div className="review-line" key={v.user.id}>
            <Avatar index={v.user.avatar} size={29} />
            <div>
              <b>
                {v.user.name} <span>{'★'.repeat(v.rating)}</span>
                {v.price ? ' · ¥' + v.price + '/人' : ''}
              </b>
              <p>{v.text}</p>
            </div>
          </div>
        ))
      ) : (
        <p className="hint">还没有饭友评价。吃过这家店的朋友可以分享评分、实际人均和推荐菜。</p>
      )}
    </section>
  )
}
function supporters(d: Dinner, r: Restaurant) {
  return d.room.members.filter((m) => d.room.votes[r.id]?.includes(m.id))
}
export function Details({ d, c, finalPage = false }: { d: Dinner; c: Choice; finalPage?: boolean }) {
  const { room } = d,
    r = c.restaurant
  const { price } = feedback(room.reviews, r)
  const mine = c.trips.find((t) => t.userId === d.me.id)
  const voters = supporters(d, r)
  const yes = d.voted(r)
  const share = async () => {
    const value = [
      room.title,
      room.date + ' ' + room.time + ' · ' + room.members.length + '人',
      r.city + ' · ' + r.name,
      r.area + ' ' + r.address,
      price ? '参考人均 ¥' + price : '',
      navigation(r, d.my.mode),
    ]
      .filter(Boolean)
      .join('\n')
    d.notify((await copyValue(value)) ? '聚餐安排已复制' : '复制失败，请稍后重试')
  }
  return (
    <Modal
      wide
      title={finalPage ? '聚餐安排' : '餐厅详情'}
      onClose={d.close}
      footer={
        room.final ? (
          <>
            <button className="btn ghost" onClick={share}>
              <Copy size={16} />
              复制安排
            </button>
            <Directions d={d} r={r} />
          </>
        ) : (
          <>
            <button
              disabled={d.busy}
              className={'btn ' + (yes ? 'outline' : 'ghost')}
              onClick={() => d.vote(r)}
            >
              {yes ? <Check size={17} /> : <ThumbsUp size={17} />}
              {yes ? '已投票' : '投一票'}
              {voters.length ? ' · ' + voters.length : ''}
            </button>
            {d.host ? (
              <Primary onClick={() => d.show('confirm')}>就吃这家</Primary>
            ) : (
              <Directions d={d} r={r} />
            )}
          </>
        )
      }
    >
      {room.final && (
        <div className="final-line">
          <CalendarDays size={18} />
          {room.date} {room.time}
          <span>{room.members.length} 人</span>
        </div>
      )}
      <FoodHeading d={d} r={r} />
      {r.dishes?.length && (
        <div className="dishes">
          <b>推荐菜</b>
          {r.dishes.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
      )}
      {mine && (
        <div className="departure-note">
          <Clock3 size={18} />
          <div>
            <b>建议你 {depart(room.time, mine.minutes)} 前出发</b>
            <p>
              从{d.my.start.name}
              {modeNames[d.my.mode]}约 {mine.minutes} 分钟，{room.time} 到店。
            </p>
          </div>
        </div>
      )}
      <section>
        <div className="row-title">
          <strong>大家怎么去</strong>
          <button className="text-button" onClick={() => d.show('info')}>
            选址分析
            <ChevronRight size={15} />
          </button>
        </div>
        <Trips d={d} c={c} />
      </section>
      {!room.final && (
        <div className="detail-support">
          <button onClick={() => d.show('ballots')}>
            {voters.length ? (
              <>
                <Faces users={voters} size={27} />
                {voters.length} 人想吃
              </>
            ) : (
              '还没有人投票'
            )}
            <ChevronRight size={15} />
          </button>
          <a target="_blank" rel="noreferrer" href={navigation(r, d.my.mode, d.my.start)}>
            在高德查看
            <ArrowUpRight size={14} />
          </a>
        </div>
      )}
      <Ratings d={d} r={r} />
      <p className="hint">{detailSource(r)}</p>
      {room.final && d.host && (
        <button className="text-button plain" onClick={() => d.show('reopen')}>
          重新开放投票
        </button>
      )}
    </Modal>
  )
}

export function Analysis({ d, c }: { d: Dinner; c: Choice }) {
  const { room, plan } = d
  const r = c.restaurant,
    w = plan?.weather
  const { price } = feedback(room.reviews, r)
  const likes = room.members.filter((m) => m.tastes.includes(r.category)).length
  const mins = new Set(c.trips.map(journeyFrom))
  const spread = c.max - c.min
  const slow = c.trips.reduce((a, b) => (a.minutes >= b.minutes ? a : b))
  const who = room.members.find((m) => m.id === slow.userId)
  return (
    <Modal
      wide
      title="选址分析"
      onClose={d.close}
      footer={
        <>
          <button className="btn ghost" onClick={() => d.requestPlan(true)} disabled={d.loading}>
            <RefreshCw size={16} className={d.loading ? 'spin' : ''} />
            重新计算
          </button>
          <Primary onClick={() => d.show('detail')}>查看餐厅</Primary>
        </>
      }
    >
      <div className="analysis-note">
        <div className="analysis-title">
          <Stars size={20} />
          <strong>
            {shortName(r.name)} · {r.area}
          </strong>
        </div>
        <p>
          {room.members.length} 人平均 {c.avg} 分钟到店。
          {room.members.length > 1
            ? spread === 0
              ? '大家的预计用时一致。'
              : (who?.id === d.me.id ? '你' : who?.name) +
                '的路程最长，预计 ' +
                c.max +
                ' 分钟，比最快到店的人多 ' +
                spread +
                ' 分钟。'
            : ''}
          {c.weatherFit && w && r.category === '火锅'
            ? w.rain
              ? '有降水，适合围坐吃火锅。'
              : '就餐时约 ' + w.temp + '°C，适合吃热腾腾的火锅。'
            : ''}
          {likes > 0 && likes + ' 人想吃' + r.category + '。'}
          {price
            ? (r.price ? '参考人均 ¥' : '饭友提供的人均约 ¥') + price + '。'
            : '人均价格暂未确认，请先询价。'}
        </p>
      </div>
      <section>
        <div className="row-title">
          <strong>行程对比</strong>
          <small>{[...mins].join(' · ')}</small>
        </div>
        <Trips d={d} c={c} />
      </section>
      {d.choices.length > 1 && (
        <section className="compare">
          <div className="row-title">
            <strong>本组候选</strong>
            <small>平均用时 / 最长用时</small>
          </div>
          {d.choices.map((o) => (
            <button
              className={r.id === o.restaurant.id ? 'selected' : ''}
              key={o.restaurant.id}
              onClick={() => d.select(o)}
            >
              <span>{shortName(o.restaurant.name)}</span>
              <i>
                <em style={{ width: (o.avg / Math.max(...d.choices.map((x) => x.max))) * 100 + '%' }} />
              </i>
              <b>
                {o.avg} / {o.max} 分钟
              </b>
            </button>
          ))}
        </section>
      )}
      {room.avoid && c.trips.some((t) => t.mode === 'drive') && (
        <p className="hint">
          {c.trips.some((t) => t.source === 'amap' && t.mode === 'drive')
            ? '驾车路线优先避拥堵。高德路况显示查询时的情况，抵达时可能有变化。'
            : '本地模型按路段等级、距市中心的距离、用餐时段和已知天气估算拥堵，未使用实时车速。'}
        </p>
      )}
      <section className="explanation">
        <strong>怎么选的？</strong>
        <p>
          先按每个人的出发点寻找折中的集合区域，再筛选菜系和已知价格。本地推荐模型根据每个人勾选的菜系和本局已有评价，寻找口味相近的餐厅。再比较大家的平均用时、最长用时和时间差，结合天气、评分
          {room.avoid ? '及拥堵延误' : ''}排序。
        </p>
        <p>
          本次有 {plan?.analyzed ?? 0} 家符合初筛条件。饭友提名的店优先展示，未知价格会保留并标注。
          {r.source === 'demo' ? '当前为样例。' : ''}
          {c.trips.some((t) => t.source === 'amap')
            ? '高德路线基于本次查询，其他行程按本地数据估算。'
            : '当前用时为估算，不能代表实时交通。'}
        </p>
        <button className="text-button" onClick={() => d.show('data')}>
          数据来源和说明
          <ChevronRight size={15} />
        </button>
      </section>
    </Modal>
  )
}

export function Ballots({ d }: { d: Dinner }) {
  const ordered = [...d.all].sort(
    (a, b) => supporters(d, b.restaurant).length - supporters(d, a.restaurant).length,
  )
  const participated = new Set(d.all.flatMap((c) => d.room.votes[c.restaurant.id] ?? []))
  return (
    <Modal
      title="饭局投票"
      onClose={d.close}
      footer={
        <>
          <button className="btn ghost" onClick={() => d.show('newFood')}>
            提名餐厅
          </button>
          <Primary onClick={d.close}>返回地图</Primary>
        </>
      }
    >
      <Intro>
        本次候选已有 {participated.size} / {d.room.members.length}{' '}
        人投票。每家限投一票，可以多选，再点一次即可撤回。
        {d.host ? '打开餐厅详情即可定店。' : '由发起人最终定店。'}
      </Intro>
      <div className="ballots">
        {ordered.length === 0 && <p className="hint">目前还没有候选餐厅。</p>}
        {ordered.map((c) => {
          const r = c.restaurant
          const voters = supporters(d, r)
          return (
            <div key={r.id} className="ballot">
              <button className="ballot-choice" onClick={() => d.select(c, true)}>
                <FoodImage r={r} />
                <span>
                  <b>{r.name}</b>
                  <small>
                    {voters.length
                      ? voters.map((m) => (m.id === d.me.id ? '我' : m.name)).join('、')
                      : '还没人投票'}
                  </small>
                </span>
              </button>
              <button
                aria-pressed={d.voted(r)}
                aria-label={'投票给' + r.name}
                className={'btn vote-btn' + (d.voted(r) ? ' voted' : '')}
                disabled={d.busy}
                onClick={() => d.vote(r)}
              >
                {d.voted(r) ? <Check size={15} /> : <ThumbsUp size={15} />}
                {voters.length} 票
              </button>
            </div>
          )
        })}
      </div>
    </Modal>
  )
}
export function ReviewDialog({ d, r }: { d: Dinner; r: Restaurant }) {
  const existing = d.room.reviews.find((v) => v.user.id === d.me.id && v.restaurantId === r.id)
  const [n, set] = useState(existing?.rating ?? 0)
  const [text, update] = useState(existing?.text || '')
  const [price, setPrice] = useState(existing?.price ?? 0)
  const other = d.room.reviews.filter((v) => v.user.id !== d.me.id)
  const nextPrice = feedback(
    [...other, { restaurantId: r.id, user: d.me, text, rating: n, price, time: 0 }],
    r,
  ).price
  const high = budgetOf(d.room)
  const excluded =
    !d.room.final && nextPrice && (nextPrice < effectiveLow(d.room.low, high) || (high && nextPrice > high))
  return (
    <Modal
      title="用餐评价"
      onClose={d.close}
      footer={
        <Primary
          onClick={() =>
            d.act(
              { type: 'review', restaurantId: r.id, rating: n, text, price: price || undefined },
              d.room.final ? 'final' : excluded ? null : 'detail',
              excluded ? '已保存，这家店不符合当前预算' : '评价已保存',
            )
          }
          disabled={!n}
          busy={d.busy}
        >
          提交评价
        </Primary>
      }
    >
      <FoodHeading d={d} r={r} />
      <Field label="这顿吃得怎么样？">
        <div className="review-stars">
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              onClick={() => set(v)}
              aria-label={v + ' 星'}
              className={n >= v ? 'active' : ''}
            >
              <Star size={30} fill={v <= n ? 'currentColor' : 'none'} />
            </button>
          ))}
          <span>{['', '很失望', '不太满意', '一般', '满意', '很棒'][n]}</span>
        </div>
      </Field>
      <Field label="上次人均花了多少？" tip="可选">
        <label className="money-input">
          ¥
          <input
            type="number"
            min={0}
            max={10000}
            inputMode="numeric"
            value={price || ''}
            placeholder="实际消费金额"
            aria-label="用餐人均"
            onChange={(e) => setPrice(amount(e.target.value))}
          />
          <span>/人</span>
        </label>
        {excluded ? (
          <p className="hint">
            饭友提供的人均约 ¥{nextPrice}，不在当前预算内。提交后这家店会移出本次候选。
          </p>
        ) : (
          !r.price &&
          !d.room.final && <p className="hint">门店人均未知时，会用本局饭友填写的平均值筛选预算。</p>
        )}
      </Field>
      <Field label="留下你的感受" tip="仅本局饭友可见">
        <textarea
          aria-label="评价内容"
          rows={4}
          className="input"
          value={text}
          onChange={(e) => update(e.target.value)}
          placeholder="推荐哪道菜？下次还会来吗？"
          maxLength={240}
        />
      </Field>
    </Modal>
  )
}
function SoftwareNotices() {
  const [text, setText] = useState('')
  const [failed, setFailed] = useState(false)
  async function read() {
    try {
      const r = await fetch('./NOTICES.txt')
      if (!r.ok) throw Error()
      setText(await r.text())
    } catch {
      setFailed(true)
    }
  }
  return (
    <details
      className="software-credits"
      onToggle={(e) => {
        if (e.currentTarget.open && !text) void read()
      }}
    >
      <summary>开源软件许可</summary>
      {text ? (
        <pre>{text}</pre>
      ) : failed ? (
        <button className="text-button" onClick={read}>
          重新载入
        </button>
      ) : (
        <p>正在读取…</p>
      )}
    </details>
  )
}
export function DataDialog({ d, weatherOnly = false }: { d: Dinner; weatherOnly?: boolean }) {
  const w = d.plan?.weather,
    room = d.room
  const at = d.plan?.calculated
  return (
    <Modal
      title={weatherOnly ? '聚餐天气' : '数据与隐私'}
      onClose={d.close}
      footer={
        <Primary onClick={() => d.requestPlan(true)} busy={d.loading}>
          <RefreshCw size={15} />
          更新推荐
        </Primary>
      }
    >
      {w ? (
        <div className="weather-detail">
          <WeatherIcon data={w} size={44} />
          <div>
            <strong>
              {room.city} · {w.description} {w.temp}°C
            </strong>
            <p>
              {w.time.replace('T', ' ').slice(0, 16)} {w.forecast ? '预报' : '实况'} ·{' '}
              {w.source === 'Open-Meteo' ? (
                <a target="_blank" rel="noreferrer" href="https://open-meteo.com/">
                  Open-Meteo
                </a>
              ) : (
                '高德天气'
              )}
            </p>
          </div>
        </div>
      ) : (
        <Intro>暂时没有这个时段的天气信息，已按其他条件推荐。</Intro>
      )}
      {weatherOnly && w && (
        <p className="weather-tip">
          {w.rain
            ? '预计有降水，步行和骑行可能更慢，建议带伞、早点出门。'
            : w.temp <= 12
              ? '天气偏冷，推荐里会优先考虑热菜和火锅。出门记得添衣。'
              : w.temp >= 30
                ? '天气较热，可以看看粤菜、江浙菜等清淡的选择。'
                : '天气对这次选址影响较小，主要比较大家的路程和口味。'}
        </p>
      )}
      {weatherOnly && (
        <button className="full-link" onClick={() => d.show('time')}>
          就餐时间
          <span>
            {dateLabel(room.date)} {room.time}
          </span>
          <ChevronRight size={16} />
        </button>
      )}
      {!weatherOnly && (
        <div className="source-list">
          <section>
            <strong>餐厅、价格和评价</strong>
            <p>
              {room.demo
                ? '这是可交互的示例饭局，含虚拟饭友。示例店铺的分店名、价格、评分和投票仅供体验。'
                : '餐厅候选来自本地公开地点、高德查询或饭友提名。店铺未提供人均时会参考本局饭友填写的平均消费。标有「饭友」的星级仅来自本局的评价。'}{' '}
              菜品图片为示意图，营业情况请以门店为准。
            </p>
          </section>
          <section>
            <strong>路线和路况</strong>
            <p>
              {d.plan?.live
                ? '部分或全部行程来自高德当前路线查询。实时路况只适用于已返回路况数据的驾车路线。'
                : d.plan?.notice ||
                  '当前未使用实时路况。12 个城市的城区驾车、骑行和步行优先按本地道路估算。公交及路网未连通的行程按距离和速度估算。'}{' '}
              彩色虚线仅示意出发点与目的地的关系。开启「路况」后可查看路线，模拟图层不能用来导航。
            </p>
            {at && (
              <small>
                最近计算于{' '}
                {new Date(at).toLocaleTimeString('zh-CN', {
                  timeZone: 'Asia/Shanghai',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
            )}
          </section>
          <section>
            <strong>位置和身份</strong>
            <p>
              不会自动定位或持续跟踪。
              {deviceOnly
                ? '单机版的饭局和位置只保存在本机，可从个人资料清空。'
                : '保存的出发点存储在饭局服务中，并对本局成员可见。'}
              设备坐标按约百米网格取整，也可以改用公共地标。
              {!deviceOnly && '可在成员页退出饭局，发起人可确认解散并删除本局记录。'}
              {deviceOnly
                ? ''
                : d.state.amap
                  ? '配置的高德服务会接收查询地点和路线端点。'
                  : '天气查询只使用城市中心坐标。'}{' '}
              {d.state.identity?.kind === 'heliu'
                ? '登录状态由合流账号管理。'
                : deviceOnly
                  ? ''
                  : '登录状态由浏览器保存。'}
            </p>
          </section>
          <section>
            <strong>地图数据</strong>
            <p>
              ©{' '}
              <a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">
                OpenStreetMap 贡献者
              </a>
              （ODbL），由{' '}
              <a
                target="_blank"
                rel="noreferrer"
                href="https://download.geofabrik.de/asia/china/shanghai.html"
              >
                Geofabrik
              </a>
              、
              <a target="_blank" rel="noreferrer" href="https://openfreemap.org/">
                OpenFreeMap
              </a>{' '}
              和{' '}
              <a target="_blank" rel="noreferrer" href="https://openmaptiles.org/">
                OpenMapTiles
              </a>{' '}
              提供。离线底图覆盖主要城区。
            </p>
            <SoftwareNotices />
          </section>
        </div>
      )}
    </Modal>
  )
}
async function nominate(d: Dinner, r: Restaurant) {
  if (d.room.final) {
    d.notify('当前饭局已经定店')
    return
  }
  if (r.city !== d.room.city) {
    d.notify('这家店不在当前饭局城市')
    return
  }
  const same = d.all.find((c) => c.restaurant.id === r.id)
  if (same) {
    d.go('home')
    d.select(same, true)
    return
  }
  const budget = d.plan?.budget ?? d.room.high
  const excluded =
    (r.price && (r.price < effectiveLow(d.room.low, budget) || (budget && r.price > budget))) ||
    (d.room.cuisines.length && !d.room.cuisines.includes(r.category))
  if (excluded) {
    d.notify('这家店与当前预算或菜系不符，请先调整筛选条件')
    return
  }
  if (await d.act({ type: 'add', restaurant: r }, null, '已提名 ' + shortName(r.name))) {
    d.setSort('智能排序')
    d.go('home')
  }
}
export function FavoriteDetail({ d, r }: { d: Dinner; r: Restaurant }) {
  const canAdd = r.city === d.room.city && !d.room.final && !(r.source === 'demo' && !d.room.demo)
  return (
    <Modal
      title="收藏的餐厅"
      onClose={d.close}
      footer={
        <>
          {canAdd && (
            <button className="btn ghost" onClick={() => nominate(d, r)}>
              加入本次饭局
            </button>
          )}
          <Directions r={r} d={d} />
        </>
      }
    >
      <FoodHeading d={d} r={r} />
      {r.dishes && (
        <div className="dishes">
          <b>推荐菜</b>
          {r.dishes.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
      )}
      <p className="hint">{detailSource(r)}</p>
    </Modal>
  )
}
export function NewRestaurant({ d }: { d: Dinner }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Restaurant[]>([])
  const [busy, setBusy] = useState(false)
  const [manual, setManual] = useState(false)
  const [name, setName] = useState('')
  const [price, setPrice] = useState(0)
  const [category, setCategory] = useState<Category>('火锅')
  const [place, setPlace] = useState<Place | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (manual) return
    let active = true
    setBusy(true)
    const timer = setTimeout(
      () => {
        api
          .food(d.room.id, q)
          .then((list) => {
            if (active) {
              setResults(list)
              setError('')
            }
          })
          .catch(() => {
            if (active) setError('暂时无法搜索，请手动添加')
          })
          .finally(() => {
            if (active) setBusy(false)
          })
      },
      q ? 280 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [d.room.id, q, manual])
  function add() {
    if (!place || !name.trim()) return
    const id =
      'local-' +
      Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => n.toString(16).padStart(2, '0')).join(
        '',
      )
    void nominate(d, {
      id,
      ...place,
      name: name.trim(),
      city: d.room.city,
      address: place.name,
      area: place.name.slice(0, 40),
      price: price || undefined,
      category,
      photo: photoFor(category),
      source: 'custom',
    })
  }
  return (
    <Modal
      title={manual ? '手动添加餐厅' : '提名餐厅'}
      back={manual ? <Back onClick={() => setManual(false)} /> : null}
      onClose={d.close}
      footer={
        manual ? (
          <Primary onClick={add} disabled={!place || !name.trim()} busy={d.busy}>
            加入候选
          </Primary>
        ) : (
          <button
            className="btn outline"
            onClick={() => {
              setName(q)
              setManual(true)
            }}
          >
            找不到？手动添加
          </button>
        )
      }
    >
      {manual ? (
        <>
          <Field label="餐厅名称">
            <input
              data-focus
              className="input"
              value={name}
              placeholder="请输入餐厅和分店名称"
              maxLength={48}
              onChange={(e) => setName(e.target.value)}
              aria-label="餐厅名称"
            />
          </Field>
          <div className="split-fields">
            <Field label="菜系">
              <select
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
                aria-label="餐厅菜系"
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="参考人均" tip="可选">
              <label className="money-input">
                ¥
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={price || ''}
                  aria-label="餐厅人均"
                  placeholder="未知"
                  onChange={(e) => setPrice(amount(e.target.value))}
                />
              </label>
            </Field>
          </div>
          <Field label="门店位置" tip={d.room.city}>
            <PlacePicker city={d.room.city} value={place} onChange={setPlace} forFood />
          </Field>
        </>
      ) : (
        <>
          <div className="place-search input">
            <Search size={17} />
            <input
              data-focus
              value={q}
              maxLength={60}
              aria-label="搜索餐厅"
              placeholder={'搜索' + d.room.city + '的餐厅'}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="row-title">
            <strong>{q ? '搜索结果' : '集合点附近'}</strong>
            <small>点选加入候选</small>
          </div>
          <div className="food-search">
            {busy ? (
              <div className="waiting">
                <SmallLoader />
                正在搜索
              </div>
            ) : results.length ? (
              results.map((r) => (
                <button
                  className="ballot-choice"
                  key={r.id}
                  onClick={() => nominate(d, r)}
                  disabled={d.busy}
                >
                  <FoodImage r={r} />
                  <span>
                    <b>{r.name}</b>
                    <small>
                      {r.area} · {r.category}
                      {r.price ? ' · ¥' + r.price + '/人' : ''}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))
            ) : (
              <p className="hint">{error || '这里暂时没有匹配的餐厅，可以手动添加一家。'}</p>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}
