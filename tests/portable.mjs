import { chromium, webkit } from 'playwright'
import { strict as assert } from 'node:assert'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const path = pathToFileURL(process.argv[2] || 'output/packages/Fandadao-' + version + '-Offline.html').href
const cities = [
  '北京',
  '广州',
  '深圳',
  '杭州',
  '成都',
  '重庆',
  '武汉',
  '南京',
  '西安',
  '长沙',
  '苏州',
  '上海',
]
const shot = 'output/playwright/file/'
mkdirSync(shot, { recursive: true })
for (const [name, engine] of [
  ['Chromium', chromium],
  ['WebKit', webkit],
]) {
  const b = await engine.launch(
    name === 'Chromium' && existsSync('/Applications/Google Chrome.app') ? { channel: 'chrome' } : {},
  )
  const ctx = await b.newContext({
    locale: 'zh-CN',
    viewport: name === 'Chromium' ? { width: 1350, height: 880 } : { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  try {
    await ctx.setOffline(true)
    const errors = [],
      network = []
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 130)))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 130))
    })
    p.on('request', (r) => {
      if (!/^(file|data|blob):/.test(r.url())) network.push(new URL(r.url()).origin)
    })
    const click = (l, n) => l.getByRole('button', { name: n, exact: true }).click()
    const dlg = p.getByRole('dialog')
    p.setDefaultTimeout(14500)
    async function ready(n = 3) {
      await p.locator('.restaurant-card').nth(2).waitFor()
      await p
        .locator('.person-marker')
        .nth(n - 1)
        .waitFor()
      await p.locator('.restaurant-list.updating').waitFor({ state: 'detached' })
      await p.locator('.map-loading').waitFor({ state: 'hidden' })
      assert.equal(await p.locator('.person-marker').count(), n)
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    }
    try {
      await p.goto(path)
      await ready()
      await p.evaluate(() => Promise.all(Array.from(document.images, (i) => i.decode())))
      await p.screenshot({ path: shot + name + '.png' })
      const top = await p.locator('.card-title').first().innerText()
      await click(p, '收藏' + top)
      await p.getByRole('button', { name: '取消收藏' + top }).waitFor()
      await p.reload()
      await ready()
      await p.getByRole('button', { name: '取消收藏' + top }).waitFor()
      console.log('PASS', name, 'file only, images, map, restaurants, saved favorite across reload')
      for (const city of name === 'Chromium' ? cities : ['北京', '上海']) {
        await p.locator('.city-weather .city').click()
        await click(dlg, city)
        await click(dlg, '切换城市')
        await dlg.waitFor({ state: 'hidden' })
        await p
          .locator('.city-weather .city')
          .getByText(city, { exact: true })
          .or(p.locator('.city-weather .city').filter({ hasText: city }))
          .first()
          .waitFor()
        await ready()
      }
      await click(p, '代填同行人')
      await dlg.getByLabel('昵称', { exact: true }).fill('小岛饭友')
      await click(dlg, '徐家汇')
      await click(dlg, '加入选址')
      await dlg.getByText('小岛饭友', { exact: true }).waitFor()
      await click(dlg, '关闭')
      await ready(4)
      await p.reload()
      await ready(4)
      assert.deepEqual(errors, [])
      assert.deepEqual(network, [])
      console.log('PASS', name, 'changed cities, added a fourth diner and reopened without network calls')
    } catch (e) {
      console.error(
        name,
        errors.slice(0, 4),
        network.slice(0, 4),
        (await p.locator('body').innerText()).slice(-160),
      )
      await p.screenshot({ path: shot + name + '-error.png' }).catch(() => {})
      throw e
    }
  } finally {
    await b.close()
  }
}
