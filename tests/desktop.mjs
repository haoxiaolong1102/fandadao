import { chromium, webkit } from 'playwright'
import { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve, basename } from 'node:path'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const port = server.address().port
await new Promise((r) => server.close(r))
const root = resolve('tmp/release')
const out = resolve('output/playwright/platform')
mkdirSync(out, { recursive: true })
const exe = process.env.DINE_NODE || process.execPath
const folder =
  process.argv[2] === 'installer'
    ? join(readFileSync(join(root, 'latest-win'), 'utf8').trim(), 'installed')
    : resolve(process.argv[2] || join(root, 'runtime'))
const records = mkdtempSync(join(tmpdir(), 'desktop-qa-'))
const base = 'http://127.0.0.1:' + port
const start = async () => {
  const preload = process.env.DINE_PUBLIC_CHECK ? [] : ['--require', resolve('tests/desktop-health.cjs')]
  const p = spawn(exe, [...preload, join(folder, 'start.cjs'), 'test'], {
    cwd: records,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      PATH: process.env.PATH,
      NO_WEATHER: '1',
      DINE_TEST_HOME: records,
      DINE_DESKTOP_PORT: String(port),
    },
  })
  const result = await Promise.race([
    once(p.stdout, 'data').then((data) => String(data[0]).trim()),
    once(p, 'exit').then(() => {
      throw Error('Failed to boot ' + basename(folder))
    }),
  ])
  assert.equal(result, 'READY ' + base)
  return async () => {
    if (p.exitCode === null) {
      p.kill('SIGTERM')
      await once(p, 'exit')
    }
  }
}
let stop = await start()
const b = await chromium.launch(existsSync('/Applications/Google Chrome.app') ? { channel: 'chrome' } : {})
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
const dialog = (p) => p.getByRole('dialog')
let h
try {
  h = await b.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN', reducedMotion: 'reduce' })
  h.setDefaultTimeout(8200)
  const f = await b.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    reducedMotion: 'reduce',
  })
  f.setDefaultTimeout(8200)
  await h.goto(base + '/')
  await h.locator('.restaurant-card').first().waitFor()
  const test = async () => await (await h.request.get(base + '/api/state')).json()
  const first = await test()
  assert.equal(first.desktop.sharing, false)
  assert.ok(!first.inviteBase)
  assert.ok(first.desktop.available, 'no private network is connected for LAN testing')
  assert.equal((await h.context().cookies())[0].name, 'fdz_desktop')
  // The desktop launcher checks the public service via its session-protected
  // loopback API. Never forward a local account, room or location to Heliu.
  const target = 'https://heliuai.com/fandadao/'
  const endpoint = base + '/api/device/online'
  assert.equal((await fetch(endpoint)).status, 401)
  for (const engine of [chromium, webkit]) {
    const check = engine === chromium ? b : await engine.launch()
    const probe = await check.newPage({ locale: 'zh-CN', serviceWorkers: 'block' })
    probe.setDefaultTimeout(12500)
    try {
      await probe.goto(base + '/')
      await click(probe, '个人资料')
      await click(probe, '使用与版本')
      const online = () => click(probe, '进入联网版')
      const local = await probe.context().cookies(base)
      assert.ok(local.some((c) => c.name === 'fdz_desktop'))
      await probe.route(endpoint, (route) => route.fulfill({ status: 503, json: { error: 'offline' } }), {
        times: 1,
      })
      await online()
      await probe.getByText(/暂时连不上合流饭局服务/).waitFor()
      assert.equal(probe.url(), base + '/')
      // Intercept the outgoing browser navigation in all modes. The opt-in release
      // test lets the bundled Node server make its own public HTTPS health check.
      await probe.route('https://heliuai.com/**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<h1>HELIU</h1>',
        }),
      )
      const [hit, response] = await Promise.all([
        probe.waitForRequest(endpoint),
        probe.waitForResponse(endpoint),
        online(),
      ])
      assert.equal(response.status(), 200, 'Session-protected desktop check failed')
      if (engine === chromium) {
        assert.ok(
          (await hit.headerValue('cookie'))?.includes('fdz_desktop='),
          'Missing desktop session on the local connection check',
        )
      }
      await probe.waitForURL(target)
      assert.equal(probe.url(), target)
      assert.deepEqual(await probe.context().cookies(target), [])
      assert.equal(await probe.evaluate(() => document.referrer), '')
      console.log(
        'PASS',
        engine.name(),
        process.env.DINE_PUBLIC_CHECK ? 'public' : 'mock',
        'desktop offline, retry with session, no room or account sent to web landing page',
      )
    } finally {
      await probe.close()
      if (check !== b) await check.close()
    }
  }
  const headers = { 'X-Fandazi': '1' }
  assert.equal(
    (await h.request.post(base + '/api/device/share', { data: { enabled: true }, headers })).status(),
    400,
  )
  assert.equal(
    (
      await h.request.post(base + '/api/device/share', {
        data: { enabled: true, room: 'not-a-room' },
        headers,
      })
    ).status(),
    403,
  )
  assert.equal((await test()).desktop.sharing, false)
  await click(h, '发起饭局')
  await dialog(h).getByLabel('饭局名称').fill('桌面约饭')
  await click(dialog(h), '下一步')
  await click(dialog(h), '新天地')
  await click(dialog(h), '创建并邀请好友')
  await dialog(h).getByText('开启同一 Wi-Fi 邀请').waitFor()
  await h.screenshot({ path: join(out, 'wifi-before.png') })
  await click(dialog(h), '开启同一 Wi-Fi 邀请')
  const value = await dialog(h).getByLabel('邀请链接').inputValue()
  const lan = new URL(value).origin
  const active = await test()
  assert.ok(lan !== base && lan === active.inviteBase)
  assert.equal(active.desktop.sharing, true)
  await f.goto(value)
  await f.getByRole('heading', { name: '桌面约饭' }).waitFor()
  await f.getByLabel('昵称', { exact: true }).fill('柚子')
  await click(f, '使用手机定位')
  await f.getByText(/定位需要 HTTPS/).waitFor()
  await click(f, '陆家嘴')
  await click(f, '加入饭局')
  await f.locator('.person-marker').nth(1).waitFor()
  await h.locator('.person-marker').nth(1).waitFor()
  const fromPhone = await (await f.request.get(lan + '/api/state')).json()
  assert.equal(fromPhone.desktop, undefined)
  assert.equal(fromPhone.identity.kind, 'lan')
  for (const path of [
    '/api/account/register',
    '/api/account/login',
    '/api/device/share',
    '/api/device/beat',
    '/api/account/logout-no-such',
  ]) {
    const r = await f.request.post(lan + path, {
      headers,
      data: { enabled: true, room: active.current.id },
    })
    assert.equal(r.status(), path.endsWith('-no-such') ? 404 : 403, path)
  }
  await click(dialog(h), '关闭本机所有饭局共享')
  await dialog(h).waitFor({ state: 'hidden' })
  assert.equal((await test()).desktop.sharing, false)
  await assert.rejects(async () => fetch(lan + '/health.json', { signal: AbortSignal.timeout(1100) }))
  await f.close()
  const dinner = (await test()).current
  assert.equal(dinner.members.length, 2)
  await stop()
  stop = await start()
  await h.reload()
  await h.locator('.person-marker').nth(1).waitFor()
  const reopened = await test()
  assert.equal(reopened.current.id, dinner.id)
  assert.equal(reopened.desktop.sharing, false)
  console.log(
    'PASS',
    basename(folder),
    'loopback, sharing on/off, phone joined, LAN credentials blocked, preserved dinner, restart private',
  )
} catch (e) {
  if (h) {
    console.log(
      (
        await h
          .locator('body')
          .innerText()
          .catch(() => '')
      ).slice(-119),
    )
    await h.screenshot({ path: join(out, 'desktop-issue.png') }).catch(() => {})
  }
  throw e
} finally {
  await b.close()
  await stop()
  rmSync(records, { recursive: true, force: true })
}
