import { GoOnline } from './Access'
import { api } from '../api'
import { deviceOnly } from '../platform'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  RotateCw,
  Send,
  UserMinus,
  UserRoundPlus,
  UsersRound,
} from 'lucide-react'
import { dateLabel, modeNames, money, shortName, type Member } from '../../shared/domain'
import { makeInviteCard } from './inviteCard'
import type { Dinner } from '../useDinner'
import { Avatar, Logo, Modal, ModeIcon, period, SmallLoader } from './bits'
import { Back, Intro, Primary } from './Forms'

export async function copyValue(value: string) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    /* Fallback below works for many LAN browsers. */
  }
  const input = document.createElement('textarea')
  input.value = value
  input.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0'
  document.body.append(input)
  input.focus()
  input.select()
  input.setSelectionRange(0, value.length)
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    input.remove()
  }
}
export function InviteDialog({ d }: { d: Dinner }) {
  const { room, state } = d
  const base = state.inviteBase || new URL('./', location.href).href
  const link = new URL(
    (state.identity?.kind === 'heliu' ? '#join=' : '?join=') + room.invite,
    base.endsWith('/') ? base : base + '/',
  ).href
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(link).hostname)
  const [copied, setCopied] = useState(false)
  const [busyCard, setBusyCard] = useState(false)
  const cardRef = useRef<SVGSVGElement>(null)
  const [card, setCard] = useState<{ file: File; href: string; key: string }>()
  const details = {
    title: room.title,
    date: room.date,
    time: room.time,
    city: room.city,
    low: room.low,
    high: room.high,
    venue: room.final?.name,
    access: local
      ? '仅限本机打开此邀请'
      : new URL(link).protocol === 'http:'
        ? '请连接和发起人相同的局域网'
        : '请只把邀请卡发给同行的朋友',
  }
  const cardKey = JSON.stringify([details, link])
  useEffect(
    () => () => {
      if (card) URL.revokeObjectURL(card.href)
    },
    [card],
  )
  useEffect(() => {
    if (card && card.key !== cardKey) setCard(undefined)
  }, [cardKey, card])
  async function createCard() {
    if (!cardRef.current) return
    setBusyCard(true)
    try {
      const file = await makeInviteCard(details, cardRef.current)
      setCard({ file, key: cardKey, href: URL.createObjectURL(file) })
    } catch {
      d.notify('未能生成邀请卡，请复制链接或直接扫码')
    } finally {
      setBusyCard(false)
    }
  }
  const ref = useRef<HTMLInputElement>(null)
  async function copy() {
    if (await copyValue(link)) {
      setCopied(true)
      d.notify('邀请链接已复制')
      setTimeout(() => setCopied(false), 1900)
    } else {
      ref.current?.select()
      d.notify('请长按复制选中的链接')
    }
  }
  async function share() {
    try {
      await navigator.share({
        title: '饭搭岛 · ' + room.title,
        text: room.city + ' · ' + dateLabel(room.date) + ' ' + room.time + '，一起来选餐厅吧',
        url: link,
      })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') await copy()
    }
  }
  const desktop = state.desktop
  if (desktop && !desktop.sharing)
    return (
      <Modal title="邀请好友" onClose={d.close}>
        <div className="app-art">
          <Logo />
          <p>各自出发，一起开饭。</p>
        </div>
        <div className="share-choice">
          <Intro>
            连接同一
            Wi-Fi，朋友就能扫码加入这场饭局。请在可信网络使用，保持桌面版打开，结束后可随时关闭共享。
          </Intro>
          <p className="hint">局域网邀请使用 HTTP，仅限同一私有子网。手机端可选地标或地图选点。</p>
          {desktop.available ? (
            <Primary
              busy={d.busy}
              onClick={() =>
                void d.apply(() => api.share(room.id, true), 'invite', '已开启同一 Wi-Fi 邀请')
              }
            >
              开启同一 Wi-Fi 邀请
            </Primary>
          ) : (
            <p className="error">未发现可用的私有网络。请连接 Wi-Fi 后重新打开。</p>
          )}
          {d.host && !room.final && room.members.length < 12 && (
            <button className="btn ghost" onClick={() => d.show('companion')}>
              代填同行人
            </button>
          )}
          <div className="share-web">
            <b>朋友不在同一个网络？</b>
            <p>可以在合流联网版另开一局。本机饭局和位置不会自动上传。</p>
            <GoOnline desktop />
          </div>
        </div>
      </Modal>
    )
  if (card && card.key === cardKey) {
    const files = [card.file]
    return (
      <Modal
        title="饭局邀请卡"
        onClose={d.close}
        classes="poster-modal"
        back={<Back onClick={() => setCard(undefined)} />}
        footer={
          <>
            {navigator.canShare?.({ files }) && (
              <button
                className="btn ghost"
                onClick={async () => {
                  try {
                    await navigator.share({ files })
                  } catch (e) {
                    if ((e as Error).name !== 'AbortError') d.notify('请先保存图片，再发给朋友')
                  }
                }}
              >
                分享图片
              </button>
            )}
            <a className="btn primary" href={card.href} download={card.file.name}>
              <Download size={17} />
              保存图片
            </a>
          </>
        }
      >
        <img
          className="poster-preview"
          src={card.href}
          alt={'饭搭岛 · ' + room.title + '的邀请卡，含本场二维码'}
        />
        <p className="hint">可长按保存，只发给同行的朋友。更换邀请链接后，旧卡的二维码会失效。</p>
      </Modal>
    )
  }
  return (
    <Modal title="邀请好友" onClose={d.close} classes="invite-modal">
      <div className="invite-content">
        <div className="share-header">
          <div className="faces">
            {room.members.slice(0, 5).map((m) => (
              <Avatar size={36} index={m.avatar} key={m.id} />
            ))}
          </div>
          <h2>{room.title}</h2>
          <p>
            {room.city} · {dateLabel(room.date)} {room.time} · {room.members.length} 人已加入
          </p>
        </div>
        <div className="qr-box" aria-label="饭局邀请二维码">
          <QRCodeSVG
            ref={cardRef}
            value={link}
            level="M"
            size={176}
            bgColor="#fff"
            fgColor="#161526"
            marginSize={1}
            title="饭局邀请二维码"
          />
        </div>
        <p className="share-hint">
          {local
            ? '当前链接仅限本机访问，可在无痕窗口体验好友加入。'
            : new URL(link).protocol === 'http:'
              ? '同一局域网的好友可扫码或打开链接加入。'
              : '微信扫码或打开邀请链接，和大家一起选餐厅。'}
        </p>
        <div className="copy-input">
          <Link2 size={17} />
          <input
            ref={ref}
            readOnly
            aria-label="邀请链接"
            value={link}
            onClick={(e) => e.currentTarget.select()}
          />
        </div>
        <div className="copy-actions">
          <button className="btn primary" onClick={copy}>
            {copied ? <Check size={17} /> : <Copy size={17} />}
            {copied ? '已复制' : '复制邀请链接'}
          </button>
          <button className="btn ghost" disabled={busyCard} onClick={createCard}>
            {busyCard ? <SmallLoader /> : <ImageIcon size={17} />}邀请卡
          </button>
          {typeof navigator.share === 'function' && (
            <button className="btn ghost" onClick={share}>
              分享
            </button>
          )}
        </div>
        <p className="hint">加入后可看见饭友的出发点，请只发给同行的朋友。</p>
        {desktop?.sharing && (
          <button
            className="text-button plain"
            disabled={d.busy}
            onClick={() =>
              void d.apply(() => api.share(room.id, false), null, '已关闭所有饭局的局域网访问')
            }
          >
            关闭本机所有饭局共享
          </button>
        )}
        {d.host && !d.room.final && d.room.members.length < 12 && (
          <button className="text-button plain" onClick={() => d.show('companion')}>
            代填同行人
          </button>
        )}
        {d.host && (
          <button className="text-button plain" onClick={() => d.show('refreshInvite')}>
            <RotateCw size={14} />
            更换邀请链接
          </button>
        )}
      </div>
    </Modal>
  )
}
function MemberCard({ m, d }: { m: Member; d: Dinner }) {
  const { room, me } = d
  const trip = d.selected?.trips.find((t) => t.userId === m.id)
  return (
    <div className="member-card">
      <button className="member-line" onClick={() => d.openMember(m)}>
        <Avatar index={m.avatar} size={44} />
        <div className="member-content">
          <div className="member-name">
            <b>
              {m.name}
              {m.id === me.id ? '（我）' : ''}
            </b>
            {room.host === m.id && <small className="host-label">发起人</small>}
            {m.sample && <small>{m.companion ? '代填' : '示例'}</small>}
          </div>
          <span>
            <ModeIcon mode={m.mode} size={15} />
            {m.start.name} · {modeNames[m.mode]}
            {trip ? ' ' + trip.minutes + ' 分钟' : ''}
          </span>
        </div>
        <ChevronRight size={17} />
      </button>
      {d.host && m.id !== me.id && (
        <button
          className="icon minus-member"
          title={'移除' + m.name}
          aria-label={'移除' + m.name}
          onClick={() => {
            d.setMemberId(m.id)
            d.show('remove')
          }}
        >
          <UserMinus size={17} />
        </button>
      )}
    </div>
  )
}
export function MembersDialog({ d }: { d: Dinner }) {
  return (
    <Modal
      title={'饭局成员（' + d.room.members.length + '）'}
      onClose={d.close}
      footer={
        <>
          <button className="btn ghost" onClick={() => d.show('chat')}>
            <MessageCircle size={16} />
            {deviceOnly ? '饭局备忘' : '饭局群聊'}
          </button>
          <Primary
            onClick={() => d.show(deviceOnly ? 'companion' : 'invite')}
            disabled={deviceOnly && (!!d.room.final || d.room.members.length >= 12)}
          >
            <UserRoundPlus size={17} />
            {deviceOnly ? '代填同行人' : '邀请好友'}
          </Primary>
        </>
      }
    >
      <Intro>
        {d.selected ? '到「' + shortName(d.selected.restaurant.name) + '」的预计用时。' : ''}
        点自己的头像可以更改位置和口味。
      </Intro>
      <div className="member-list">
        {d.room.members.map((m) => (
          <MemberCard key={m.id} m={m} d={d} />
        ))}
      </div>
      {d.host && !deviceOnly && !d.room.final && d.room.members.length < 12 && (
        <button className="full-link" onClick={() => d.show('companion')}>
          代填同行人
          <span>
            对方不在线
            <ChevronRight size={16} />
          </span>
        </button>
      )}
      {d.room.demo && (
        <p className="hint">标有「示例」的饭友可以由发起人代为调整，真实成员只能自己设置出发点。</p>
      )}
      {d.host && (
        <button className="text-button disband" onClick={() => d.show('disband')}>
          {deviceOnly ? '删除这场饭局' : '解散饭局'}
        </button>
      )}
      {!d.host && (
        <button className="text-button" onClick={() => d.show('leave')}>
          退出饭局
        </button>
      )}
    </Modal>
  )
}
export function MemberInfo({ d }: { d: Dinner }) {
  const m = d.selectedMember
  const trip = d.selected?.trips.find((t) => t.userId === m.id)
  return (
    <Modal
      title="饭友信息"
      onClose={d.close}
      back={<Back onClick={() => d.show('members')} />}
      footer={<Primary onClick={() => d.show('chat')}>去群聊</Primary>}
    >
      <div className="person-heading">
        <Avatar index={m.avatar} size={58} />
        <h3>{m.name}</h3>
      </div>
      <div className="settings-summary">
        <p>
          出发地点<b>{m.start.name}</b>
        </p>
        <p>
          出行方式<b>{modeNames[m.mode]}</b>
        </p>
        {trip && (
          <p>
            到{shortName(d.selected!.restaurant.name)}
            <b>
              {trip.km} 公里 · {trip.minutes} 分钟
            </b>
          </p>
        )}
        <p>
          想吃的菜<b>{m.tastes.join('、') || '都可以'}</b>
        </p>
        <p>
          预算上限<b>{m.limit ? '¥' + m.limit : '跟随饭局预算'}</b>
        </p>
      </div>
    </Modal>
  )
}
export function ChatDialog({ d }: { d: Dinner }) {
  const [value, setValue] = useState('')
  const bottom = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null)
  const { room } = d
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [room.messages.length, room.messages.at(-1)?.id])
  async function send(e: FormEvent) {
    e.preventDefault()
    const sent = value.trim()
    if (!sent || d.busy) return
    setValue('')
    if (!(await d.act({ type: 'message', text: sent }, false))) setValue(sent)
    input.current?.focus()
  }
  return (
    <Modal
      title={deviceOnly ? '本机饭局备忘' : '饭局群聊（' + room.members.length + '）'}
      onClose={d.close}
      classes="chat-modal"
      footer={
        <form className="chat-input" onSubmit={send}>
          <input
            className="input"
            data-focus
            aria-label="聊天内容"
            ref={input}
            placeholder="一起商量吃什么…"
            maxLength={450}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button
            type="submit"
            disabled={!value.trim() || d.busy}
            className="btn primary"
            aria-label="发送"
          >
            {d.busy ? <SmallLoader /> : <Send size={18} />}
          </button>
        </form>
      }
    >
      <div className="chat-header">
        <div>
          <b>{room.title}</b>
          <p>
            {room.city} · {dateLabel(room.date)} {room.time} · {money(room.low, room.high)}
          </p>
        </div>
        <button className="icon" aria-label="查看饭友" onClick={() => d.show('members')}>
          <UsersRound size={21} />
        </button>
      </div>
      <div className="conversation" role="log" aria-live="polite">
        {room.messages.length === 0 && (
          <div className="chat-empty">
            <MessageCircle size={29} />
            和饭友们打个招呼吧
          </div>
        )}
        {room.messages.map((m) => {
          const writer = room.members.find((u) => u.id === m.from)
          if (m.system)
            return (
              <div className="system-message" key={m.id}>
                {m.text}
              </div>
            )
          const mine = m.from === d.me.id
          return (
            <div className={'chat-message' + (mine ? ' mine' : '')} key={m.id}>
              <Avatar index={writer?.avatar ?? 8} size={33} />
              <div className="chat-inner">
                <small>
                  {mine ? '我' : (writer?.name ?? '已退出的饭友')}
                  {writer?.sample ? '（示例）' : ''} · {period(m.time)}
                </small>
                <p>{m.text}</p>
              </div>
            </div>
          )
        })}
        <div ref={bottom} />
      </div>
    </Modal>
  )
}

export function DisbandDialog({ d }: { d: Dinner }) {
  const [snapshot] = useState({ id: d.room.id, revision: d.room.revision, title: d.room.title })
  const stale = snapshot.id !== d.room.id || snapshot.revision !== d.room.revision
  const remove = async () => {
    if (stale || !d.host) return
    const done = await d.apply(
      () => api.disband(snapshot.id, snapshot.revision),
      null,
      deviceOnly ? '已删除这场饭局' : '已解散饭局',
    )
    if (done) {
      try {
        localStorage.removeItem('fd-seen-' + snapshot.id)
      } catch {
        /* optional */
      }
    }
  }
  return (
    <Modal
      title={deviceOnly ? '删除这场饭局？' : '解散饭局？'}
      onClose={d.close}
      footer={
        <>
          <button className="btn ghost" onClick={() => d.show('members')}>
            {stale ? '返回成员页' : '取消'}
          </button>
          <button className="btn danger-action" onClick={remove} disabled={d.busy || stale || !d.host}>
            {deviceOnly ? '确认删除' : '确认解散'}
          </button>
        </>
      }
    >
      <Intro>
        「{snapshot.title}」的出发点、{deviceOnly ? '备忘' : '群聊'}
        、投票和评价将一起删除，无法恢复。个人收藏保留。{!deviceOnly && '所有成员将离开，原邀请立即失效。'}
      </Intro>
      {d.state.rooms.length === 1 && <p className="hint">这是最后一场饭局，删除后将回到新的体验局。</p>}
      {stale && (
        <p className="error" role="alert">
          饭局有新变化，请返回成员页核对后再操作。
        </p>
      )}
    </Modal>
  )
}
