import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strToU8, zipSync, unzipSync } from 'fflate'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../..', import.meta.url)))
const load = (f) => readFileSync(f, 'utf8')
const { version } = JSON.parse(load('package.json'))
const name = 'Fandadao-' + version + '-Server'
const entries = {}
const add = (rel, bytes, compression = 6) => {
  assert(!rel.includes('..') && !entries[name + '/' + rel])
  entries[name + '/' + rel] = [bytes, { level: compression, mtime: new Date('2026-01-01T00:00:00Z') }]
}
function folder(src, dst) {
  for (const f of readdirSync(src, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (f.name.startsWith('.')) continue
    const p = join(src, f.name),
      key = dst + '/' + f.name
    if (f.isDirectory()) {
      folder(p, key)
      continue
    }
    assert(f.isFile() && /\.(?:html|css|js|txt|gz|svg|png|webp|webmanifest)$/.test(f.name), p)
    add(key, readFileSync(p), /\.(gz|png|webp)$/.test(f.name) ? 0 : 6)
  }
}
assert(existsSync('dist/sw.js'), 'Run npm run bundle first')
folder('dist', 'www')
folder('server/data', 'data')
const result = await build({
  stdin: {
    contents:
      "export {application} from './server/application';export {localAccess} from './server/network'",
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  target: 'node22.13',
  format: 'cjs',
  write: false,
  metafile: true,
  legalComments: 'inline',
  define: { 'process.env.NODE_ENV': '"production"' },
  charset: 'utf8',
})
add('dinner.cjs', result.outputFiles[0].contents)
const licenses = load('tmp/release/runtime/NOTICES.txt')
for (const path of Object.keys(result.metafile.inputs)) {
  if (!path.startsWith('node_modules/')) continue
  const root = path.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)(?:\/node_modules\/(?:@[^/]+\/)?[^/]+)*/)[0]
  const { name, version } = JSON.parse(load(root + '/package.json'))
  assert(licenses.includes(name + ' ' + version + ' ('), 'Missing dependency notice for ' + name)
}
add('THIRD-PARTY.txt', strToU8(licenses))
for (const f of ['LICENSE', 'NOTICE.md', '.env.example', 'docs/data.md', 'docs/images.md'])
  add(f, readFileSync(f))
add('start.cjs', readFileSync('platform/server/start.cjs'))
add('README.md', readFileSync('platform/server/README.md'))
const zip = zipSync(entries)
const out = 'output/packages/' + name + '.zip'
mkdirSync('output/packages', { recursive: true })
writeFileSync(out, zip)
const unpacked = unzipSync(zip)
for (const [file, [bytes]] of Object.entries(entries))
  assert(Buffer.from(unpacked[file]).equals(Buffer.from(bytes)))
console.log(out, zip.length, 'bytes,', Object.keys(entries).length, 'verified files')
