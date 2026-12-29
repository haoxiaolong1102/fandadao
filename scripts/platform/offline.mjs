/**
 * Build a file:// edition. Data stays in the page. There is no local web server,
 * service worker, remote map tile request, key, or browser-wide fetch override.
 */
import { build } from 'esbuild'
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../..', import.meta.url)))
const read = (file) => readFileSync(file, 'utf8')
const { version } = JSON.parse(read('package.json'))
const types = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' }
function dataURL(file) {
  assert(/^(?:brand|images)\/[a-z\d-]+\.(svg|webp|png)$/i.test(file), file)
  return 'data:' + types[extname(file)] + ';base64,' + readFileSync('public/' + file).toString('base64')
}
function edit(haystack, needle, value) {
  assert(haystack.includes(needle), 'Build input changed: ' + needle)
  return haystack.replaceAll(needle, () => value)
}
const maps = readdirSync('public/maps')
  .filter((f) => f.endsWith('.json.gz'))
  .sort()
assert.equal(maps.length, 12)
const database = {}
for (const [dir, files, base] of [
  ['maps', maps, 'public'],
  ['local', ['cities.json.gz', 'places.json.gz'], 'server'],
]) {
  for (const file of files) {
    const input = (base === 'server' ? 'server/data' : 'public/maps') + '/' + file
    database['./' + dir + '/' + file] = readFileSync(input).toString('base64')
  }
}
const pack = {
  name: 'dine-file',
  setup(b) {
    b.onResolve({ filter: /\/platform$/ }, () => ({ path: resolve('platform/portable/platform.ts') }))
    b.onResolve({ filter: /^\.\/catalog-source$/ }, () => ({ path: resolve('src/ondevice/source.ts') }))
    b.onResolve({ filter: /^\/(brand|images)\// }, (a) => ({
      path: dataURL(a.path.slice(1)),
      external: true,
    }))
    b.onLoad({ filter: /[\\/]src[\\/].+\.tsx?$/ }, ({ path }) => {
      let s = read(path)
      // Only the file build reads this local map adapter. Network requests are
      // disabled by the document policy, including fetches from third-party code.
      if (path.endsWith('render.ts')) s = edit(s, 'await fetch(path)', 'await readPackedFile(path)')
      if (path.endsWith('Dining.tsx'))
        s = edit(s, "await fetch('./NOTICES.txt')", "await readPackedFile('./NOTICES.txt')")
      if (path.endsWith('Access.tsx')) {
        s = edit(s, "'已安装'", "'离线单文件版'")
        s = edit(
          s,
          "'打开图标即可使用。'",
          "'保留这份 HTML 文件。下次用同一浏览器打开即可继续，清理浏览器数据可能丢失记录。'",
        )
      }
      if (path.endsWith('planner.ts')) s = edit(s, 'fandadao-device-v1', 'fandadao-file-v1')
      s = s.replace(/\.\/((?:brand|images)\/[\w-]+\.(?:svg|webp|png))/g, (_, file) => dataURL(file))
      return { contents: s, loader: path.endsWith('.tsx') ? 'tsx' : 'ts' }
    })
  },
}
const result = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  write: false,
  outdir: 'virtual',
  platform: 'browser',
  format: 'iife',
  jsx: 'automatic',
  charset: 'utf8',
  target: ['chrome100', 'safari15.4'],
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.AMAP_WEB_KEY': 'undefined',
    'process.env.NO_WEATHER': '"1"',
  },
  plugins: [pack],
  minify: true,
  legalComments: 'inline',
  metafile: true,
})
const piece = (ext) => result.outputFiles.find((o) => o.path.endsWith(ext)).text
const css = piece('.css')
const js = piece('.js')
assert(!css.includes('url(/') && !js.includes('./brand/') && !js.includes('./images/'))
assert(
  !Object.keys(result.metafile.inputs).some((f) =>
    /^server\/(access|catalog-source|store|api)\.ts$/.test(f),
  ),
)
const deps = new Set()
for (const input of Object.keys(result.metafile.inputs)) {
  const match = input.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)
  if (match) deps.add(match[1])
}
const notices = ['LICENSE', 'NOTICE.md', 'docs/data.md'].map(read)
for (const dep of [...deps].sort()) {
  const dir = 'node_modules/' + dep + '/'
  const files = readdirSync(dir).filter((n) => /^(license|licence|copying|notice)(?:[.-].*)?$/i.test(n))
  assert(files.length > 0, dep)
  notices.push(
    dep +
      ' ' +
      JSON.parse(read(dir + 'package.json')).version +
      '\n' +
      files.map((n) => read(dir + n)).join('\n'),
  )
}
const script = [
  '(()=>{',
  'const fileData=' + JSON.stringify(database) + ';',
  'const attribution=' + JSON.stringify(notices.join('\n\n')) + ';',
  'async function readPackedFile(key) {',
  '  if(key==="./NOTICES.txt") return new Response(attribution);',
  '  if(!Object.prototype.hasOwnProperty.call(fileData,key)) throw Error("未找到本地数据");',
  '  const bytes=atob(fileData[key]), out=new Uint8Array(bytes.length);',
  '  for(let i=0;i<bytes.length;i++)out[i]=bytes.charCodeAt(i);',
  '  return new Response(out);',
  '}',
  js,
  '})()',
]
  .join('\n')
  .replace(/<\/script/gi, '<\\/script')
const hash = createHash('sha256').update(script).digest('base64')
const html = [
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  '<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#0b0e14">',
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-' +
    hash +
    "'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'; connect-src 'none'\">",
  '<title>饭搭岛 ' +
    version +
    ' · 离线版</title><link rel="icon" href="' +
    dataURL('brand/favicon.svg') +
    '">',
  '<style>' +
    css +
    '</style></head><body><div id="root"></div><noscript>请在浏览器开启 JavaScript 后重新打开饭搭岛。</noscript>',
  '<script>' + script + '</script></body></html>',
].join('\n')
mkdirSync('output/packages', { recursive: true })
const file = 'output/packages/Fandadao-' + version + '-Offline.html'
writeFileSync(file, html)
console.log(file, Buffer.byteLength(html), 'bytes,', maps.length, 'maps,', deps.size, 'third-party notices')
