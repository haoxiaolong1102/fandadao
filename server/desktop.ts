import { createServer, type Server } from 'node:http'
import { once } from 'node:events'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { application } from './application'
import { localAccess } from './network'
import { fail } from './errors'

const port = Number(process.env.DINE_DESKTOP_PORT ?? 47832)
const base = 'http://127.0.0.1:' + port
const data = process.env.DINE_HOME!
const mode = process.argv[2]
let shared: Server | undefined
let running = false
let last = Date.now()
const heartbeats = new Map<string, number>()
const local = application()
const host = createServer(local)
function stop() {
  shared?.close()
  host.close()
  setTimeout(() => process.exit(0), 260).unref()
}
function openWindows() {
  const files = [
    join(process.env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ]
  const executable = files.find((f) => existsSync(f))
  const open = executable
    ? spawn(
        executable,
        [
          '--app=' + base + '/',
          '--user-data-dir=' + join(data, 'profile'),
          '--no-first-run',
          '--no-default-browser-check',
          '--window-size=1440,910',
        ],
        { detached: true, stdio: 'ignore', windowsHide: false },
      )
    : spawn(
        join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'),
        ['url.dll,FileProtocolHandler', base + '/'],
        { detached: true, windowsHide: true, stdio: 'ignore' },
      )
  open.on('error', () => {
    console.error('未找到可用浏览器')
    process.exit(5)
  })
  open.unref()
}
async function main() {
  if (!data || !process.env.DINE_BUNDLE_DIR) throw Error('缺少程序目录')
  mkdirSync(data, { recursive: true, mode: 0o700 })
  const access = localAccess()
  local.locals.desktop = {
    enabled: () => Boolean(shared),
    available: Boolean(access),
    beat(key: string) {
      last = Date.now()
      heartbeats.set(key, last)
    },
    async set(on: boolean) {
      if (running) fail('正在切换共享设置', 409)
      if (!on) {
        const old = shared
        shared = undefined
        delete process.env.SHARED_LAN_URL
        old?.close()
        old?.closeAllConnections()
        return
      }
      if (shared) return
      if (!access) fail('请连接到可用的私有 Wi-Fi 后重新打开应用')
      running = true
      try {
        const child = createServer(application(true, access))
        child.listen(port, access.address)
        await once(child, 'listening')
        shared = child
        process.env.SHARED_LAN_URL = 'http://' + access.address + ':' + port
      } catch {
        fail('无法开启共享，请检查网络状态和端口占用', 503)
      } finally {
        running = false
      }
    },
  }
  try {
    host.listen(port, '127.0.0.1')
    await once(host, 'listening')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      try {
        const r = await fetch(base + '/health.json', {
          redirect: 'error',
          signal: AbortSignal.timeout(2000),
        })
        const p = (await r.json()) as { app?: string; identity?: string }
        if (p.app === 'fandadao' && p.identity === 'desktop' && mode === 'windows') {
          openWindows()
          return
        }
      } catch {
        /* let the launcher show an error */
      }
      process.exitCode = 4
      return
    }
    throw e
  }
  console.log('READY ' + base)
  if (mode === 'windows') {
    openWindows()
    setInterval(() => {
      const now = Date.now()
      for (const [k, seen] of heartbeats) if (now - seen > 190000) heartbeats.delete(k)
      if (now - last > 190000 && !heartbeats.size) stop()
    }, 15000).unref()
  }
  if (mode === 'mac') {
    process.stdin.on('end', stop)
    process.stdin.resume()
  }
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
void main().catch((error) => {
  console.error(String(error?.code || '启动失败'))
  process.exit(2)
})
