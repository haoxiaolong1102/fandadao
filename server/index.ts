import 'dotenv/config'
import { createServer } from 'node:http'
import { application } from './application'
import { localAccess } from './network'

const arg = (flag: string) =>
  process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined
const port = Number(arg('--port') || process.env.PORT || 5173)
const host = arg('--host') || process.env.HOST || '127.0.0.1'
if (host === '0.0.0.0') process.env.HOST = host
const production = process.argv.includes('--production')
const sharing = production && process.argv.includes('--lan')
const lan = sharing ? localAccess() : null
if (lan) process.env.SHARED_LAN_URL = 'http://' + lan.address + ':' + port
const app = application(production, lan)
const server = createServer(app)
if (!production) {
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' })
  app.use(vite.middlewares)
}
const listenHost = sharing ? '127.0.0.1' : host
server.listen(port, listenHost, () => console.log('饭搭岛  http://' + listenHost + ':' + port))
if (lan)
  createServer(app).listen(port, lan.address, () =>
    console.log('同一局域网的手机可访问  ' + process.env.SHARED_LAN_URL),
  )
else if (sharing) console.warn('未找到私有局域网地址，目前仅本机可访问。')
