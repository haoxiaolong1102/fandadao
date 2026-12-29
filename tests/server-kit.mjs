import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { join, dirname, resolve, sep } from 'node:path'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { unzipSync } from 'fflate'
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const prefix = 'Fandadao-' + version + '-Server'
const zip = unzipSync(readFileSync('output/packages/' + prefix + '.zip'))
const temp = mkdtempSync(join(tmpdir(), 'fandadao-test-'))
const dir = join(temp, prefix)
const probe = createServer()
probe.listen(0, '127.0.0.1')
await once(probe, 'listening')
const port = probe.address().port
await new Promise((r) => probe.close(r))
const origin = 'http://127.0.0.1:' + port
let processHandle
async function up() {
  const proc = (processHandle = spawn(process.execPath, [join(dir, 'start.cjs')], {
    cwd: temp,
    env: {
      PATH: process.env.PATH,
      NO_WEATHER: '1',
      SystemRoot: process.env.SystemRoot,
      PORT: String(port),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  }))
  let captured = ''
  proc.stderr.on('data', (b) => (captured += b.toString().slice(0, 120)))
  await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(Error('Startup timeout ' + captured)), 15000)
    proc.once('exit', () => {
      clearTimeout(timer)
      fail(Error('Startup failed: ' + captured))
    })
    proc.stdout.on('data', (b) => {
      if (b.toString().includes(origin)) {
        clearTimeout(timer)
        ok()
      }
    })
  })
}
async function down() {
  if (!processHandle || processHandle.exitCode != null || processHandle.signalCode != null) return
  const end = once(processHandle, 'exit')
  processHandle.kill('SIGTERM')
  await end
}
let cookie = ''
async function api(path, data) {
  const r = await fetch(origin + '/api/' + path, {
    headers: { Cookie: cookie, Origin: origin, 'X-Fandazi': '1', 'Content-Type': 'application/json' },
    ...(data ? { method: 'POST', body: JSON.stringify(data) } : {}),
  })
  assert.equal(r.status, 200, path)
  const h = r.headers.get('set-cookie')
  if (h) cookie = h.split(';')[0]
  assert.equal(r.headers.get('cache-control'), 'no-store')
  return r.json()
}
try {
  for (const [name, bytes] of Object.entries(zip)) {
    const path = resolve(temp, name)
    assert(
      path.startsWith(dir + sep) &&
        !name.includes('..') &&
        !name.includes('node_modules') &&
        !name.includes('.data/'),
    )
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, bytes)
  }
  await up()
  const health = await (await fetch(origin + '/health.json')).json()
  assert.deepEqual(health, { app: 'fandadao', version, identity: 'local' })
  assert((await (await fetch(origin + '/')).text()).includes('饭搭岛'))
  for (const suffix of ['/start.cjs', '/.env', '/data/cities.json.gz', '/.data/fandazi.sqlite'])
    assert.equal((await fetch(origin + suffix)).status, 404)
  const guest = await api('state')
  assert.equal(guest.current.members.length, 3)
  const p = await api('rooms/' + guest.current.id + '/plan')
  assert(p.choices.length >= 3)
  const creds = { login: 'demo_kit', password: randomUUID() }
  const before = await api('account/register', creds)
  assert.equal(before.me.id, guest.me.id)
  assert.equal(before.identity.kind, 'local')
  console.log(
    'PASS Node',
    process.version,
    'fresh temp directory, no npm installation, 3 diners,',
    p.choices.length,
    'candidates, sign up',
  )
  await down()
  cookie = ''
  await up()
  await api('state')
  const after = await api('account/login', creds)
  assert.equal(after.me.id, before.me.id)
  assert.equal(after.current.id, before.current.id)
  console.log('PASS restart, new session, sign in and original dinner restored')
} finally {
  await down()
  rmSync(temp, { recursive: true, force: true })
}
