// Load only the configuration next to this distribution. All writes go to the configured data folder.
const { existsSync } = require('node:fs')
const { join } = require('node:path')
const { createServer } = require('node:http')
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 13))
  throw Error('请使用 Node.js 22.13 或更新版本，推荐 Node.js 24。')
process.chdir(__dirname)
if (existsSync('.env')) process.loadEnvFile('.env')
if (process.platform !== 'win32') process.umask(0o077)
process.env.DINE_BUNDLE_DIR = __dirname
const port = Number(process.env.PORT || 5173)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT 须为 1 至 65535 的整数。')
if (process.env.PUBLIC_URL) {
  const url = new URL(process.env.PUBLIC_URL)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    throw Error('PUBLIC_URL 须为 HTTPS 站点的根地址。')
}
const share = process.argv.includes('--lan')
if (share && process.env.PUBLIC_URL) throw Error('局域网共享与 PUBLIC_URL 请单独使用。')
if (process.env.HOST && !['127.0.0.1', 'localhost'].includes(process.env.HOST))
  throw Error('服务包仅监听本机地址。局域网共享请用 --lan。')
const { application, localAccess } = require('./dinner.cjs')
const network = share ? localAccess() : null
if (network) process.env.SHARED_LAN_URL = 'http://' + network.address + ':' + port
const app = application(true, network)
const local = createServer(app)
local.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? '该端口已被占用，请修改 .env 中的 PORT。' : e.message)
  process.exit(1)
})
local.listen(port, '127.0.0.1', () => {
  console.log('饭搭岛已启动  http://127.0.0.1:' + port + '/')
  if (network) {
    const wifi = createServer(app)
    wifi.on('error', () => console.error('局域网端口不可用。当前仅本机可访问。'))
    wifi.listen(port, network.address, () =>
      console.log('同一网络访问  ' + process.env.SHARED_LAN_URL + '/'),
    )
  } else if (share) console.warn('未检测到可用的私有网络。当前仅本机可访问。')
  console.log('按 Ctrl+C 停止服务。')
})
