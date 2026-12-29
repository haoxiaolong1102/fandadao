import { strict as assert } from 'node:assert'
import test from 'node:test'
import { restaurantsAmap, routeAmap, searchAmap, getWeather } from '../server/providers'
import { defaultPrefs, sampleGroup, examples } from '../server/demo'
import { amapCoord, distance } from '../shared/geo'
import { cities } from '../shared/cities'
import { dateInChina } from '../shared/domain'
import { recommend } from '../server/recommend'

const group = sampleGroup({ id: 'host', name: '我', avatar: 0 }, '上海')
const r = examples[0]
function fake(t: import('node:test').TestContext, data: (u: URL) => unknown) {
  const orig = globalThis.fetch
  const key = process.env.AMAP_WEB_KEY
  process.env.AMAP_WEB_KEY = 'mock-no-key'
  t.after(() => {
    globalThis.fetch = orig
    if (key) process.env.AMAP_WEB_KEY = key
    else delete process.env.AMAP_WEB_KEY
  })
  globalThis.fetch = async (input) => Response.json(data(new URL(String(input))))
}
test('AMap restaurant business fields, missing fields and coordinates', async (t) => {
  fake(t, (url) => {
    assert.equal(url.searchParams.get('key'), 'mock-no-key')
    assert.ok(url.pathname.endsWith('/v5/place/around'))
    assert.equal(url.searchParams.get('types'), '050000')
    assert.equal(url.searchParams.get('show_fields'), 'business')
    return {
      status: '1',
      pois: [
        {
          id: 'a12345',
          name: '围炉火锅',
          type: '餐饮服务',
          address: '一号街',
          location: amapCoord(r),
          business: {
            cost: '106.5',
            rating: '4.7',
            business_area: '人民广场',
            opentime_today: '10:00-23:00',
          },
        },
        {
          id: 'a12346',
          name: '广东茶楼',
          location: amapCoord(group[0].start),
          business: { cost: [], rating: [] },
        },
        { id: 'a12347', name: '缺失位置', location: [] },
      ],
    }
  })
  const rows = await restaurantsAmap('上海', r)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].price, 107)
  assert.equal(rows[0].rating, 4.7)
  assert.equal(rows[0].category, '火锅')
  assert.equal(rows[0].area, '人民广场')
  assert.ok(distance(r, rows[0]) < 0.001)
  assert.equal(rows[1].price, undefined)
  assert.equal(rows[1].rating, undefined)
  assert.equal(rows[1].category, '粤菜')
})
test('AMap driving strategy 33, travel duration, polyline and congestion', async (t) => {
  const line = amapCoord(group[0].start) + ';' + amapCoord(r)
  fake(t, (url) => {
    assert.equal(url.searchParams.get('strategy'), '33')
    assert.equal(url.searchParams.get('show_fields'), 'cost,polyline,tmcs')
    assert.equal(url.searchParams.get('origin'), amapCoord(group[0].start))
    assert.equal(url.searchParams.get('destination'), amapCoord(r))
    return {
      status: '1',
      route: {
        paths: [
          {
            distance: '4350',
            cost: { duration: '1215' },
            steps: [
              { polyline: line, tmcs: [{ tmc_status: '拥堵', tmc_distance: '1500', tmc_polyline: line }] },
            ],
          },
        ],
      },
    }
  })
  const p = await routeAmap(group[0], r, true)
  assert.equal(p.source, 'amap')
  assert.equal(p.minutes, 20)
  assert.equal(p.km, 4.4)
  assert.equal(p.segments?.[0].status, '拥堵')
  assert.equal(p.path?.length, 4)
  assert.ok(p.delay > 0)
})
test('transit, walking, cycling and city-restricted POI search', async (t) => {
  fake(t, (url) => {
    if (url.pathname.endsWith('place/text')) {
      assert.equal(url.searchParams.get('region'), '310000')
      assert.equal(url.searchParams.get('city_limit'), 'true')
      return { status: '1', pois: [{ location: amapCoord(r), name: '人民广场' }] }
    }
    if (url.pathname.endsWith('transit/integrated')) {
      assert.equal(url.searchParams.get('city1'), '021')
      assert.equal(url.searchParams.get('city2'), '021')
      return { status: '1', route: { transits: [{ distance: '6000', cost: { duration: '1800' } }] } }
    }
    return {
      status: '1',
      route: {
        paths: [
          { distance: '3000', cost: { duration: url.pathname.endsWith('walking') ? '2700' : '900' } },
        ],
      },
    }
  })
  assert.equal((await searchAmap('上海', '人民'))[0].name, '人民广场')
  assert.equal((await routeAmap({ ...group[0], mode: 'transit' }, r, true)).minutes, 30)
  assert.equal((await routeAmap({ ...group[0], mode: 'walk' }, r, true)).minutes, 45)
  assert.equal((await routeAmap({ ...group[0], mode: 'bike' }, r, true)).minutes, 15)
})
test('failed key falls back to local estimates, never labels live data', async (t) => {
  fake(t, () => ({ status: '0', info: 'INVALID_USER_KEY' }))
  const plan = await recommend(
    {
      ...defaultPrefs(),
      id: 'demo-test',
      members: group,
      demo: true,
      extra: [],
      reviews: [],
      host: 'host',
      invite: 'token',
      revision: 1,
      votes: {},
      created: 0,
      messages: [],
    },
    null,
  )
  assert.ok(plan.choices.length > 0)
  assert.ok(!plan.live)
  assert.match(plan.notice || '', /本地数据/)
  assert.ok(plan.choices.flatMap((c) => c.trips).every((t) => t.source !== 'amap'))
})
test('future weather uses meal hour and city center only', async (t) => {
  const key = dateInChina(1) + 'T19:00'
  fake(t, (url) => {
    assert.equal(url.searchParams.get('latitude'), cities[0].center.lat.toFixed(2))
    assert.equal(url.searchParams.get('longitude'), cities[0].center.lng.toFixed(2))
    return {
      current: { time: '2026-06-18T12:00', temperature_2m: 27, weather_code: 0 },
      hourly: { time: [key], temperature_2m: [11.1], weather_code: [63] },
    }
  })
  const w = await getWeather({ city: '上海', date: dateInChina(1), time: '19:30' })
  assert.equal(w?.forecast, true)
  assert.equal(w?.time, key)
  assert.equal(w?.temp, 11)
  assert.equal(w?.rain, true)
})

test('first batch uses verified routes even when offline estimates appear faster', async (t) => {
  const queries = new Set<string>()
  let requests = 0
  const pois = examples.slice(0, 10).map((restaurant, i) => ({
    id: 'test' + i,
    name: restaurant.name,
    location: amapCoord(restaurant),
    cityname: '上海市',
    business: { cost: '110', rating: '4.5' },
  }))
  fake(t, (url) => {
    if (url.pathname.endsWith('/place/around')) {
      queries.add(url.searchParams.get('keywords')!)
      return { status: '1', pois }
    }
    requests++
    return { status: '1', route: { paths: [{ distance: '7000', cost: { duration: '3300' } }] } }
  })
  const p = await recommend(
    {
      ...defaultPrefs(),
      id: 'daytime',
      time: '23:59',
      date: dateInChina(),
      cuisines: ['火锅', '粤菜', '烤肉', '江浙菜', '川菜', '湘菜'],
      members: group,
      demo: false,
      extra: [],
      reviews: [],
      host: 'host',
      invite: 'token',
      revision: 1,
      votes: {},
      created: 0,
      messages: [],
    },
    null,
  )
  assert.ok(p.choices.length > 6)
  assert.equal(queries.size, 6)
  assert.ok(p.live)
  assert.equal(requests, 18)
  assert.ok(
    p.choices.slice(0, 3).every((c) => c.trips.every((t) => t.source === 'amap' && t.minutes === 55)),
  )
})
test('tomorrow uses projected travel times instead of current road conditions', async (t) => {
  let routes = 0
  fake(t, (url) => {
    if (!url.pathname.endsWith('/place/around')) routes++
    return {
      status: '1',
      pois: examples.slice(0, 5).map((r, i) => ({ id: 'test' + i, name: r.name, location: amapCoord(r) })),
    }
  })
  const p = await recommend(
    {
      ...defaultPrefs(),
      id: 'tomorrow',
      date: dateInChina(1),
      members: group,
      demo: false,
      extra: [],
      reviews: [],
      host: 'host',
      invite: 'token',
      revision: 1,
      votes: {},
      created: 0,
      messages: [],
    },
    null,
  )
  assert.equal(routes, 0)
  assert.equal(p.live, false)
  assert.ok(p.choices.every((c) => c.trips.every((t) => t.source !== 'amap')))
  assert.match(p.notice ?? '', /估算/)
})
