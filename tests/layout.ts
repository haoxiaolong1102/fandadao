/** Exercise real components at desktop and phone breakpoints; use only local data. */
import { chromium, type Page } from 'playwright'
import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync } from 'node:fs'
import { startTestServer } from './server'
import { cities } from '../shared/cities'
import { dateInChina } from '../shared/domain'
const { base, stop } = await startTestServer()
const browser = await chromium.launch({
  headless: true,
  ...(existsSync('/Applications/Google Chrome.app') ? { channel: 'chrome' } : {}),
})
const dir = 'output/playwright'
mkdirSync(dir, { recursive: true })
const errors: string[] = []
const makePage = async (phone = false) => {
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    isMobile: phone,
    hasTouch: phone,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(8500)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base)
  await page.locator('.restaurant-card').nth(2).waitFor()
  await page.locator('.person-marker').nth(2).waitFor()
  return page
}
const snap = (page: Page, file: string) =>
  page.screenshot({ path: dir + '/' + file + '.png', animations: 'disabled' })
const audit = async (p: Page, where: string) => {
  const warnings = await p.evaluate(() => {
    const problems: string[] = []
    if (document.body.scrollWidth > window.innerWidth + 1)
      problems.push('horizontal overflow ' + document.body.scrollWidth)
    const clips = [
      '.filters button',
      '.list-heading',
      '.title-line',
      '.card-top',
      '.vote-row',
      '.food-meta',
      '.travel-meta',
      '.modal-top',
      '.modal-footer',
      '.profile-fields',
      '.nav-actions',
      '.confirmed',
      '.people-actions',
      '.inline',
    ]
    document.querySelectorAll<HTMLElement>(clips.join(',')).forEach((el) => {
      if (el.getBoundingClientRect().width > 0 && el.scrollWidth > el.clientWidth + 2)
        problems.push(
          'clip ' +
            el.className +
            ' ' +
            el.textContent?.slice(0, 25) +
            ' ' +
            el.scrollWidth +
            '>' +
            el.clientWidth,
        )
    })
    document.querySelectorAll<HTMLElement>('.restaurant-card').forEach((card) => {
      const votes = card.querySelector<HTMLElement>('.vote-row')
      if (votes && card.getBoundingClientRect().bottom - votes.getBoundingClientRect().bottom < 6)
        problems.push('restaurant vote bar clipped')
    })
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.person-info,.person-pic,.map-pin .pin-body,.map-name,.map-insight,.traffic-control,.map-full,.map-right',
      ),
    ).filter((n) => n.offsetWidth > 0)
    const rects = nodes.map((el) => el.getBoundingClientRect())
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i],
          b = rects[j]
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w > 7 && h > 7)
          problems.push(
            'map overlap ' +
              nodes[i].className +
              ' ' +
              nodes[j].className +
              ' ' +
              Math.round(w) +
              'x' +
              Math.round(h),
          )
      }
    if (
      document.querySelector('.restaurant-card') &&
      document.querySelectorAll('.rank').length !== document.querySelectorAll('.restaurant-card').length
    )
      problems.push('card rank count')
    return problems
  })
  if (warnings.length) console.log(where, warnings)
  errors.push(...warnings.map((s) => where + ' ' + s))
}
const desktop = await makePage()
const mobile = await makePage(true)
const dialog = () => mobile.getByRole('dialog')
try {
  for (const [w, h] of [
    [320, 640],
    [360, 740],
    [375, 812],
    [390, 844],
    [414, 896],
    [430, 932],
    [480, 850],
    [570, 870],
    [660, 900],
    [760, 860],
    [768, 1024],
    [820, 1180],
    [960, 870],
    [980, 860],
    [1024, 768],
    [1130, 750],
    [1180, 880],
    [1240, 836],
    [1280, 720],
    [1280, 800],
    [1366, 768],
    [1440, 900],
    [1536, 851],
    [1536, 864],
    [1536, 960],
    [1920, 760],
    [1920, 970],
    [2560, 1440],
    [1728, 1117],
    [1920, 1080],
  ]) {
    const p = w < 761 ? mobile : desktop
    await p.setViewportSize({ width: w, height: h })
    await p.waitForFunction(() => {
      const c = document.querySelector<HTMLCanvasElement>('.map-canvas')!
      // A wide layout can be letterboxed: the width stays fixed while its height changes.
      // Wait for both axes of the canvas and its overlay markers to finish resizing.
      const scale = Math.min(2.4, Math.max(1.5, window.devicePixelRatio))
      return (
        Math.abs(c.width - c.clientWidth * scale) < 4 && Math.abs(c.height - c.clientHeight * scale) < 4
      )
    })
    await audit(p, w + '×' + h)
    if ([320, 390, 414, 760, 980, 1024, 1280, 1366, 1536, 1920].includes(w))
      await snap(p, 'layout-' + w + 'x' + h)
  }
  console.log('Checked 30 viewport sizes')
  await desktop.setViewportSize({ width: 1366, height: 840 })
  for (const c of [...cities.slice(1), cities[0]]) {
    await desktop.locator('.city-weather .city').click()
    const modal = desktop.getByRole('dialog')
    await modal.getByRole('button', { name: c.name, exact: true }).click()
    const response = desktop.waitForResponse((r) => r.url().includes('/plan') && r.ok())
    await modal.getByRole('button', { name: '切换城市', exact: true }).click()
    await response
    await desktop.locator('.restaurant-list.updating').waitFor({ state: 'detached' })
    await desktop.locator('.person-marker').nth(2).waitFor()
    await desktop.locator('.map-loading').waitFor({ state: 'hidden' })
    const count = await desktop.locator('.restaurant-card').count()
    if (count < 3) errors.push(c.name + ' not enough choices')
    await audit(desktop, c.name)
    if (['北京', '成都', '杭州', '广州', '重庆'].includes(c.name)) await snap(desktop, 'city-' + c.adcode)
  }
  console.log('Checked twelve city data sets')
  await mobile.setViewportSize({ width: 375, height: 812 })
  await mobile.locator('.mode-filter').click()
  await dialog().getByRole('button', { name: '公共交通' }).click()
  await dialog().getByText('更改', { exact: true }).click()
  await mobile.context().grantPermissions(['geolocation'], { origin: base })
  await mobile.context().setGeolocation({ longitude: 121.45674, latitude: 31.23871, accuracy: 8 })
  await dialog().getByRole('button', { name: '使用手机定位' }).click()
  await dialog().locator('.current-position').waitFor()
  await dialog().getByRole('button', { name: '保存' }).click()
  await dialog().waitFor({ state: 'hidden' })
  const state = await (await mobile.request.get(base + '/api/state')).json()
  assert.equal(state.current.members[0].start.lng, 121.457)
  assert.equal(state.current.members[0].start.lat, 31.239)
  assert.equal(state.current.members[0].mode, 'transit')
  console.log('Verified explicit geolocation and coordinate rounding')
  await mobile.locator('.restaurant-card .card-title').first().click()
  await snap(mobile, 'detail-mobile')
  await audit(mobile, 'mobile-detail')
  await dialog().getByRole('button', { name: '关闭' }).click()
  await mobile.locator('.filters>button').nth(1).click()
  await dialog().getByRole('button', { name: '¥50–100' }).click()
  await snap(mobile, 'budget-mobile')
  await dialog().getByRole('button', { name: '保存' }).click()
  await mobile.locator('.restaurant-list.updating').waitFor({ state: 'detached' })
  await mobile.getByRole('button', { name: '提名餐厅' }).click()
  await dialog().getByRole('button', { name: '找不到？手动添加' }).click()
  await dialog().getByLabel('餐厅名称').fill('手动添加的家常菜馆')
  await dialog().getByLabel('餐厅菜系').selectOption('家常菜')
  await dialog().getByLabel('餐厅人均').fill('86')
  await dialog().getByRole('button', { name: '地图选点' }).click()
  await dialog()
    .locator('canvas')
    .click({ position: { x: 109, y: 115 } })
  await dialog().getByLabel('地点备注').fill('人民广场旁')
  await snap(mobile, 'picker-mobile')
  await dialog().getByRole('button', { name: '选这里' }).click()
  await dialog().getByRole('button', { name: '加入候选' }).click()
  await mobile.getByRole('button', { name: '手动添加的家常菜馆', exact: true }).waitFor()
  assert.equal(await mobile.locator('.card-title').first().innerText(), '手动添加的家常菜馆')
  await mobile.getByRole('button', { name: '邀请好友' }).click()
  await snap(mobile, 'invite-mobile')
  await dialog().getByRole('button', { name: '关闭' }).click()
  console.log('Verified mobile price filter, map picker, manual nomination and invite')
  const { current } = await (await mobile.request.get(base + '/api/state')).json()
  const headers = { 'X-Fandazi': '1' }
  await mobile.request.post(base + '/api/rooms/' + current.id + '/action', {
    headers,
    data: {
      type: 'edit',
      patch: {
        title: '和大学同学一起约饭，庆祝毕业十周年',
        date: dateInChina(33),
        cuisines: ['家常菜', '小吃快餐', '江浙菜', '火锅'],
        low: 0,
        high: 1000,
      },
    },
  })
  for (let i = 0; i < 9; i++) {
    const context = await browser.newContext()
    await context.request.get(base + '/api/invite?code=' + current.invite)
    const res = await context.request.post(base + '/api/join', {
      headers,
      data: {
        invite: current.invite,
        profile: { name: '在人民广场的饭友' + i, avatar: i },
        member: { start: cities[0].center, mode: 'drive', limit: 0, tastes: [] },
      },
    })
    assert.equal(res.status(), 200)
    await context.close()
  }
  await mobile.locator('.person-marker').nth(11).waitFor()
  await mobile.locator('.restaurant-list.updating').waitFor({ state: 'detached' })
  for (const width of [320, 360, 390, 414, 980, 1440]) {
    await mobile.setViewportSize({ width, height: 840 })
    await mobile.waitForFunction(() => {
      const c = document.querySelector<HTMLCanvasElement>('.map-canvas')!
      // A wide layout can be letterboxed: the width stays fixed while its height changes.
      // Wait for both axes of the canvas and its overlay markers to finish resizing.
      const scale = Math.min(2.4, Math.max(1.5, window.devicePixelRatio))
      return (
        Math.abs(c.width - c.clientWidth * scale) < 4 && Math.abs(c.height - c.clientHeight * scale) < 4
      )
    })
    await audit(mobile, '12-person ' + width)
    if ([320, 390, 1440].includes(width)) await snap(mobile, 'full-party-' + width)
  }
  console.log('Verified a 12-person group with nine friends starting at one location')
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(errors)
  await snap(mobile, 'layout-failure-mobile')
  await snap(desktop, 'layout-failure-desktop')
  throw e
} finally {
  await browser.close()
  await stop()
}
