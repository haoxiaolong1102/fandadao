import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'

export async function startTestServer(dbPath = ':memory:') {
  const local = createServer()
  local.listen(0, '127.0.0.1')
  await once(local, 'listening')
  const address = local.address()
  if (typeof address !== 'object' || !address) throw Error('no ephemeral port')
  const { port } = address
  await new Promise<void>((done) => local.close(() => done()))
  const proc = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts', '--production'], {
    env: {
      ...process.env,
      AMAP_WEB_KEY: '',
      PUBLIC_URL: '',
      DB_PATH: dbPath,
      HOST: '127.0.0.1',
      PORT: String(port),
      NO_WEATHER: '1',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const exit = () => {
    if (proc.exitCode === null) proc.kill('SIGTERM')
  }
  process.once('exit', exit)
  await new Promise<void>((resolve, reject) => {
    const pending = setTimeout(() => reject(Error('Server startup timed out')), 10000)
    proc.stdout.on('data', (s) => {
      if (s.toString().includes('http://')) {
        clearTimeout(pending)
        resolve()
      }
    })
    proc.once('exit', (c) => {
      clearTimeout(pending)
      reject(Error('Test server exited ' + c))
    })
  })
  return {
    base: 'http://127.0.0.1:' + port,
    stop: async () => {
      process.off('exit', exit)
      if (proc.exitCode === null) {
        exit()
        await once(proc, 'exit')
      }
    },
  }
}
