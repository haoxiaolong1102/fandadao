import { chromium, webkit, type Page, type Locator, type Browser } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { startTestServer } from './server'
import type { State } from '../shared/domain'

const baseServer = await startTestServer()
const url = baseServer.base + '/'
const out = 'output/playwright/platform'
mkdirSync(out, { recursive: true })
const panel = (p: Page) => p.getByRole('dialog')
const click = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true }).click()
const ready = async (p: Page, n = 3) => {
  await p.locator('.restaurant-card').first().waitFor()
  await p
    .locator('.person-marker')
    .nth(n - 1)
    .waitFor()
  await p.locator('.restaurant-list.updating').waitFor({ state: 'hidden' })
  assert.equal(await p.locator('.person-marker').count(), n)
}
const shot = (p: Page, file: string) => p.screenshot({ path: out + '/' + file + '.png' })
const checkWidth = async (p: Page) => {
  const v = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(v <= 1, 'overflow ' + v)
}
async function getState(p: Page): Promise<State> {
  return await (await p.request.get(url + 'api/state')).json()
}
async function editLocation(p: Page) {
  await click(p, '出发点与出行方式')
  await panel(p).locator('button.current-position').click()
}
async function checkBrowser(b: Browser, name: string) {
  const ctx = await b.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    geolocation: { longitude: 121.45674, latitude: 31.23871, accuracy: 8 },
    permissions: ['geolocation'],
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  const bug: string[] = []
  p.on('pageerror', (e) => bug.push(e.message))
  p.setDefaultTimeout(9000)
  const deviceRequests: string[] = []
  let offline = false
  p.on('request', (r) => {
    if (offline && r.url().includes('/api/'))
      deviceRequests.push(r.method() + ' ' + new URL(r.url()).pathname)
  })
  try {
    await p.goto(url)
    await ready(p)
    const sw = await p.evaluate(async () =>
      Promise.race([
        navigator.serviceWorker.ready.then((w) => w.scope),
        new Promise((r) => setTimeout(() => r(''), 10000)),
      ]),
    )
    assert.equal(sw, url)
    const current = await getState(p)
    const id = current.me.id
    await editLocation(p)
    await click(panel(p), '使用手机定位')
    await panel(p).getByText('南京西路附近', { exact: true }).waitFor()
    await panel(p).getByText(/8 米/).waitFor()
    assert.deepEqual((await getState(p)).current.members[0].start, current.current.members[0].start)
    await checkWidth(p)
    await shot(p, name + '-location')
    await click(panel(p), '保存')
    await panel(p).waitFor({ state: 'hidden' })
    const saved = (await getState(p)).current.members.find((m) => m.id === id)!
    assert.deepEqual(saved.start, { lng: 121.457, lat: 31.239, name: '南京西路附近' })
    await ctx.setGeolocation({ longitude: 116.406, latitude: 39.903, accuracy: 9 })
    await editLocation(p)
    await click(panel(p), '使用手机定位')
    await panel(p)
      .getByText(/更接近北京/)
      .waitFor()
    await shot(p, name + '-outside')
    await click(panel(p), '关闭')
    console.log('✓ ' + name + ' system geolocation, explicit save and out-of-city handling')
    await click(p, '个人资料')
    await click(panel(p), '注册或登录')
    await checkWidth(p)
    await shot(p, name + '-signup')
    const account = 'dine_' + name
    await panel(p).locator('[name=username]').fill(account)
    await panel(p).locator('[name=password]').fill('local-test-5194')
    await panel(p).locator('[name=confirm]').fill('wrong-code')
    await click(panel(p), '注册并保留饭局')
    await panel(p).getByText('两次输入的密码不一致。').waitFor()
    await panel(p).locator('[name=confirm]').fill('local-test-5194')
    await click(panel(p), '注册并保留饭局')
    await panel(p).waitFor({ state: 'hidden' })
    await ready(p)
    assert.equal((await getState(p)).identity?.login, account.toLowerCase())
    await click(p, '个人资料')
    await panel(p)
      .getByRole('button', { name: /已登录/ })
      .click()
    await click(panel(p), '退出登录')
    await click(panel(p), '确认退出登录')
    await panel(p).waitFor({ state: 'hidden' })
    await ready(p)
    assert.notEqual((await getState(p)).me.id, id)
    await click(p, '个人资料')
    await click(panel(p), '注册或登录')
    await click(panel(p), '登录')
    await panel(p).locator('[name=username]').fill(account)
    await panel(p).locator('[name=password]').fill('local-test-5194')
    await click(panel(p), '登录账号')
    await panel(p).waitFor({ state: 'hidden' })
    await ready(p)
    assert.equal((await getState(p)).me.id, id)
    const stored = await getState(p)
    assert.equal(stored.current.members.find((m) => m.id === id)?.start.name, '南京西路附近')
    console.log('✓ ' + name + ' local sign-up, form validation, logout and sign-in')
    await click(p, '个人资料')
    await click(panel(p), '安装与使用')
    await panel(p).getByText('进入单机版').click()
    await p.getByText('单机版 · 仅保存在本机').waitFor()
    await ready(p)
    offline = true
    await ctx.setOffline(true)
    await click(p, '代填同行人')
    await checkWidth(p)
    assert.equal(await panel(p).getByText('使用手机定位').count(), 0)
    await panel(p).getByLabel('昵称', { exact: true }).fill('同桌好友')
    await click(panel(p), '徐家汇')
    await click(panel(p), '加入选址')
    await panel(p).getByText('同桌好友', { exact: true }).waitFor()
    await click(panel(p), '关闭')
    await ready(p, 4)
    const first = await p.locator('.card-title').first().innerText()
    await click(p, '收藏' + first)
    await p.getByRole('button', { name: '取消收藏' + first }).waitFor()
    await p.reload()
    await ready(p, 4)
    await p.getByRole('button', { name: '取消收藏' + first }).waitFor()
    await checkWidth(p)
    await shot(p, name + '-offline')
    await click(p, '个人资料')
    await click(panel(p), '本机记录')
    await click(panel(p), '清空本机记录')
    assert.ok(
      await panel(p)
        .getByText(/清空会永久删除/)
        .isVisible(),
    )
    await click(panel(p), '确认清空本机记录')
    await panel(p).waitFor({ state: 'hidden' })
    await ready(p, 3)
    offline = false
    await ctx.setOffline(false)
    await p.goto(url)
    await ready(p)
    assert.deepEqual(deviceRequests, [])
    assert.equal((await getState(p)).me.id, id)
    assert.deepEqual(bug, [])
    console.log(
      '✓ ' +
        name +
        ' cached PWA, adding another diner offline, persistent favorites, safe clear, no device data sent',
    )
  } catch (e) {
    await shot(p, name + '-problem').catch(() => {})
    console.error(
      name,
      (
        await p
          .locator('body')
          .innerText()
          .catch(() => '')
      ).slice(-225),
      bug,
    )
    throw e
  } finally {
    await ctx.close()
  }
}
async function injectedCases(b: Browser) {
  const ctx = await b.newContext({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    locale: 'zh-CN',
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(6000)
  await p.addInitScript(`(()=>{
    let num=0
    Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
       getCurrentPosition(ok,err){
         num++
         if(num<=3){err({code:num});return}
         setTimeout(()=>ok({timestamp:Date.now(),coords:{longitude:121.45674,latitude:31.23871,accuracy:20}}),700)
       },
    }})
    Object.defineProperty(window,'locateCount',{get:()=>num})
 })()`)
  try {
    await p.goto(url)
    await ready(p)
    await editLocation(p)
    assert.equal(await p.evaluate(() => Reflect.get(window, 'locateCount')), 0)
    for (const msg of [/未获得定位权限/, /定位暂时不可用/, /定位超时/]) {
      await click(panel(p), '使用手机定位')
      await panel(p).getByText(msg).waitFor()
    }
    await click(panel(p), '使用手机定位')
    await click(panel(p), '取消定位')
    await p.waitForTimeout(810)
    await panel(p).getByText('当前选择 · 江宁路').waitFor()
    await click(panel(p), '使用手机定位')
    await click(panel(p), '新天地')
    await p.waitForTimeout(810)
    await panel(p).locator('.current-position').getByText('新天地').waitFor()
    await click(panel(p), '保存')
    await panel(p).waitFor({ state: 'hidden' })
    const st = await getState(p)
    assert.equal(st.current.members.find((m) => m.id === st.me.id)?.start.name, '新天地')
    console.log(
      '✓ Disabled / unavailable / timed-out location, cancellation and delayed callback after manual selection',
    )
  } finally {
    await ctx.close()
  }
}

try {
  const b = await chromium.launch(
    existsSync('/Applications/Google Chrome.app') ? { channel: 'chrome' } : {},
  )
  try {
    await checkBrowser(b, 'Chrome')
    await injectedCases(b)
  } finally {
    await b.close()
  }
  const a = await webkit.launch()
  try {
    await checkBrowser(a, 'WebKit')
  } finally {
    await a.close()
  }
} finally {
  await baseServer.stop()
}
