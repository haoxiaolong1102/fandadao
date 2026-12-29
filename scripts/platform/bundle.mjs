import { build } from 'esbuild'
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

process.chdir(fileURLToPath(new URL('../..', import.meta.url)))
if (!existsSync('dist/sw.js')) throw Error('请先运行 npm run build')
const target = resolve('tmp/release/runtime')
rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
const copy = (source, file) =>
  cpSync(source, join(target, file), { recursive: true, filter: (src) => !src.includes('.DS_Store') })
copy('platform/desktop/start.cjs', 'start.cjs')
copy('dist', 'www')
copy('server/data', 'data')
copy('docs/data.md', 'DATA.md')
const deps = new Set(['react', 'react-dom', 'scheduler', 'lucide-react', 'fflate', 'qrcode.react', 'zod'])
for (const name of ['desktop']) {
  const result = await build({
    entryPoints: ['server/' + name + '.ts'],
    outfile: join(target, name + '.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node24',
    metafile: true,
    legalComments: 'inline',
    minify: false,
    charset: 'utf8',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  for (const path of Object.keys(result.metafile.inputs)) {
    const match = path.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)(?:\/node_modules\/(?:@[^/]+\/)?[^/]+)*/)
    if (match) deps.add(match[0].slice('node_modules/'.length))
  }
}
const notices = []
for (const name of [...deps].sort()) {
  const root = join('node_modules', name),
    info = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const files = readdirSync(root).filter((f) => /^(license|licence|copyright|notice)(?:[.-].*)?$/i.test(f))
  notices.push(
    info.name +
      ' ' +
      info.version +
      ' (' +
      (info.license || 'see notice') +
      ')\n' +
      files.map((f) => readFileSync(join(root, f), 'utf8')).join('\n'),
  )
  if (!files.length) console.warn('Check attribution for ' + name)
}
writeFileSync(join(target, 'NOTICES.txt'), notices.join('\n\n====================\n\n'))
const key = createHash('sha256')
  .update(readFileSync(join(target, 'www/sw.js')))
  .digest('hex')
  .slice(0, 16)
console.log('饭搭岛运行包', key, notices.length, '项软件许可')
