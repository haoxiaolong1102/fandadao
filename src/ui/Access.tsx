import { useState, type FormEvent } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Download,
  KeyRound,
  MapPin,
  Share,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import { api } from '../api'
import {
  appleMobile,
  cloudOnly,
  currentRoot,
  deviceOnly,
  install,
  isInstalled,
  localLink,
  nativeLocal,
  official,
  promptAvailable,
  signIn,
} from '../platform'
import type { Dinner } from '../useDinner'
import { Back, Intro, Primary } from './Forms'
import { Logo, Modal } from './bits'

const cloudMessage = '在合流登录同一个账号，就能在不同设备查看饭局和收藏。'
function localMessage(d: Dinner) {
  switch (d.state.identity?.kind) {
    case 'heliu':
      return cloudMessage
    case 'device':
      return '单机饭局只保存在这台设备，不会同步到合流账号。'
    case 'lan':
      return '正在使用同一 Wi-Fi 的访客身份。换设备或清除网站数据后，需重新加入饭局。'
    case 'local':
      return '使用当前饭局服务器的账号登录，可以找回这里的饭局和收藏。'
    default:
      return '访客身份保存在当前浏览器。注册本机账号后，能在这台饭局服务器上找回饭局。'
  }
}

export function AccessRows({ d }: { d: Dinner }) {
  const kind = d.state.identity?.kind
  return (
    <div className="access-rows">
      {d.state.desktop?.sharing && (
        <button className="full-link" onClick={() => d.show('invite')}>
          <UsersRound size={17} />
          同一 Wi-Fi 邀请已开启
          <ChevronRight size={17} />
        </button>
      )}
      {kind !== 'lan' && (
        <button className="full-link" onClick={() => d.show('account')}>
          <KeyRound size={17} />
          {kind === 'heliu'
            ? '合流账号'
            : kind === 'local'
              ? '已登录 · ' + d.state.identity?.login
              : kind === 'device'
                ? '本机记录'
                : '注册或登录'}
          <ChevronRight size={17} />
        </button>
      )}
      <button className="full-link" onClick={() => d.show('install')}>
        <Download size={17} />
        {nativeLocal || isInstalled || d.state.desktop ? '使用与版本' : '安装与使用'}
        <ChevronRight size={17} />
      </button>
      <Intro>{localMessage(d)}</Intro>
    </div>
  )
}
export function Account({ d }: { d: Dinner }) {
  const kind = d.state.identity?.kind
  const authenticated = kind === 'local' || kind === 'heliu'
  const [mode, setMode] = useState<'register' | 'login'>('register')
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const title = deviceOnly
    ? '本机记录'
    : authenticated
      ? kind === 'heliu'
        ? '合流账号'
        : '本机账号'
      : '注册或登录'
  const create = mode === 'register'
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{3,29}$/.test(login.trim()))
      return setError('账号须为 4–30 位字母、数字、下划线或短横线，以字母或数字开头。')
    if (password.trim().length < 10) return setError('密码至少需要 10 个字符。')
    if (create && password !== again) return setError('两次输入的密码不一致。')
    setError('')
    setBusy(true)
    try {
      await api.authenticate(mode, login.trim(), password)
      location.replace(currentRoot)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  async function leave() {
    if (!confirm) {
      setConfirm(true)
      return
    }
    setBusy(true)
    try {
      if (deviceOnly) await api.clear()
      else if (kind === 'heliu') {
        const response = await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
          redirect: 'error',
        })
        if (!response.ok) throw Error('退出失败，请重试。')
      } else await api.logout()
      location.reload()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Modal title={title} onClose={d.close} back={<Back onClick={() => d.show('profile')} />}>
      {authenticated || deviceOnly ? (
        <>
          <div className="account-title">
            <ShieldCheck size={22} />
            <strong>
              {deviceOnly ? '单机版' : kind === 'heliu' ? '已使用合流登录' : d.state.identity?.login}
            </strong>
          </div>
          <Intro>{localMessage(d)}</Intro>
          <div className="settings-summary">
            <p>
              饭局<b>{d.state.rooms.length} 场</b>
            </p>
            <p>
              收藏<b>{d.state.favorites.length} 家</b>
            </p>
          </div>
          {confirm && (
            <p className="error">
              {deviceOnly
                ? '清空会永久删除本设备上的单机饭局、出发点和收藏。'
                : kind === 'heliu'
                  ? '也会在这个浏览器中退出合流网站。'
                  : '将在这个浏览器中退出，其他设备保持登录。'}
            </p>
          )}
          <div className="access-actions">
            {confirm && (
              <button className="btn ghost" onClick={() => setConfirm(false)}>
                取消
              </button>
            )}
            <button className="btn outline" onClick={leave} disabled={busy}>
              {confirm ? '确认' : ''}
              {deviceOnly ? '清空本机记录' : '退出登录'}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="access-tabs">
            {(['register', 'login'] as const).map((key, i) => (
              <button
                key={key}
                aria-pressed={mode === key}
                onClick={() => {
                  setMode(key)
                  setError('')
                  setPassword('')
                  setAgain('')
                }}
              >
                {i ? '登录' : '注册'}
              </button>
            ))}
          </div>
          <Intro>
            {create
              ? '把当前访客的饭局和收藏保存在本机账号下。这里的账号仅用于这台饭局服务器，请使用独立密码。'
              : '登录后会切换到已有账号。访客饭局单独保存，退出账号后可返回。'}
          </Intro>
          <form className="access-form" onSubmit={submit}>
            <label>
              账号
              <input
                className="input"
                value={login}
                placeholder="4–30 位字母或数字等"
                name="username"
                autoCapitalize="none"
                autoComplete="username"
                maxLength={30}
                onChange={(e) => setLogin(e.target.value)}
              />
            </label>
            <label>
              密码
              <input
                className="input"
                type="password"
                value={password}
                name="password"
                placeholder="至少 10 个字符"
                autoComplete={create ? 'new-password' : 'current-password'}
                maxLength={128}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {create && (
              <label>
                确认密码
                <input
                  className="input"
                  type="password"
                  value={again}
                  placeholder="再次输入密码"
                  name="confirm"
                  autoComplete="new-password"
                  maxLength={128}
                  onChange={(e) => setAgain(e.target.value)}
                />
              </label>
            )}
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? '请稍候…' : create ? '注册并保留饭局' : '登录账号'}
            </button>
          </form>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </Modal>
  )
}
export function InstallDialog({ d }: { d: Dinner }) {
  const [available, refresh] = useState(promptAvailable())
  const desktop = !/Android|iPhone|Mobile/i.test(navigator.userAgent)
  return (
    <Modal title="安装与使用" onClose={d.close} back={<Back onClick={() => d.show('profile')} />}>
      <div className="app-art">
        <Logo />
        <p>各自出发，一起开饭。</p>
      </div>
      <div className="access-story">
        <div>
          <Download size={18} />
          <div>
            <b>
              {nativeLocal || isInstalled || d.state.desktop
                ? '已安装'
                : appleMobile
                  ? '添加到 iPhone 或 iPad'
                  : desktop
                    ? '安装到桌面'
                    : '安装到手机'}
            </b>
            <p>
              {d.state.desktop
                ? '从桌面打开饭搭岛。原有的账号、收藏和饭局保存在本机。'
                : nativeLocal || isInstalled
                  ? '打开图标即可使用。'
                  : !window.isSecureContext
                    ? '局域网链接可在浏览器里使用。安装和系统定位需要 HTTPS。'
                    : appleMobile
                      ? '用 Safari 打开，轻点「共享」，选择「添加到主屏幕」，开启「作为网页 App 打开」。'
                      : desktop
                        ? '使用 Edge 或 Chrome 打开，点击地址栏的安装图标，或在浏览器菜单中选择安装。'
                        : '在浏览器菜单中选择「安装应用」或「添加到主屏幕」。'}
            </p>
          </div>
        </div>
        <div>
          <UsersRound size={18} />
          <div>
            <b>朋友一起选</b>
            <p>
              {deviceOnly
                ? '单机模式可以代填同行人的出发点。加入朋友的在线饭局，请打开对方的链接或扫码。'
                : '发起饭局后分享邀请卡，好友可以各自设置出发点、预算和口味。'}
            </p>
          </div>
        </div>
        <div>
          <MapPin size={18} />
          <div>
            <b>位置由你决定</b>
            <p>只在点击定位后请求一次。可以直接选地铁站，保存前请核对位置。</p>
          </div>
        </div>
      </div>
      {available && !d.state.desktop && (
        <Primary
          onClick={async () => {
            const result = await install()
            refresh(false)
            if (result === 'accepted') d.notify('已确认安装')
          }}
        >
          安装饭搭岛
        </Primary>
      )}
      {d.state.desktop ? (
        <GoOnline desktop />
      ) : deviceOnly ? (
        <GoOnline />
      ) : (
        <a href={localLink} className="full-link">
          进入单机版
          <ChevronRight size={18} />
        </a>
      )}
      {cloudOnly && (
        <a href="/toolkit/fandadao" className="full-link">
          星爵工具台 · 其他版本
          <ArrowUpRight size={17} />
        </a>
      )}
      <p className="hint">饭搭岛 1.1.1 · 合流 HELIU</p>
    </Modal>
  )
}
export function GoOnline({ desktop = false }: { desktop?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [err, error] = useState('')
  async function connect() {
    if (!nativeLocal && !desktop) {
      location.replace(currentRoot)
      return
    }
    try {
      setBusy(true)
      error('')
      if (location.protocol === 'fdd-app:' && window.webkit?.messageHandlers?.openOnline) {
        if (await window.webkit.messageHandlers.openOnline.postMessage('open')) return
        throw Error()
      }
      const response = await fetch(desktop ? './api/device/online' : official + 'health.json', {
        cache: 'no-store',
        // The desktop endpoint authenticates the local visitor. Never send those credentials off-device.
        credentials: desktop ? 'same-origin' : 'omit',
        redirect: 'error',
        signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(6000) : undefined,
      })
      if (!response.ok) throw Error()
      const service = await response.json()
      if (service.app !== 'fandadao' || (!desktop && service.identity !== 'heliu')) throw Error()
      location.assign(official)
    } catch {
      error('暂时连不上合流饭局服务，可以继续使用本机功能。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="online-action">
      <button className="btn outline" disabled={busy} onClick={connect}>
        {busy ? '连接中…' : '进入联网版'}
        <ArrowUpRight size={16} />
      </button>
      {err && (
        <p role="alert" className="error">
          {err}
        </p>
      )}
    </div>
  )
}
export function SignInPage({ code }: { code: string | null }) {
  return (
    <main className="sign-in-view">
      <section className="gate-art">
        <div className="shell">
          <Logo />
          <h1>
            {code ? '朋友喊你吃饭啦' : '各自出发，'}
            <br />
            <span>{code ? '一起来选餐厅' : '一起开饭。'}</span>
          </h1>
        </div>
      </section>
      <section className="gate-entry shell">
        <div>
          <p>
            <Check /> 比较每个人的路程、预算和口味
          </p>
          <p>
            <MapPin /> 定位可选，保存后同桌好友可见
          </p>
          <p>
            <Share /> 用合流账号同步饭局和收藏
          </p>
        </div>
        <div>
          <a className="btn primary" href={signIn(code)}>
            注册或登录合流
            <ArrowUpRight size={17} />
          </a>
          <a className="btn ghost" href={localLink}>
            先试用单机版
          </a>
        </div>
      </section>
    </main>
  )
}
