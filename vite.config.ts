import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'

const data = ['places.json.gz', 'cities.json.gz']
const licenses = ['react', 'react-dom', 'scheduler', 'lucide-react', 'qrcode.react', 'zod', 'fflate']
  .map((name) => {
    const root = resolve('node_modules', name)
    const v = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version
    return name + ' ' + v + '\n\n' + readFileSync(resolve(root, 'LICENSE'), 'utf8')
  })
  .join('\n\n–––––––––––––––\n\n')
export default defineConfig({
  base: './',
  build: { target: ['es2020', 'safari15.4', 'chrome100'] },
  plugins: [
    react(),
    {
      name: 'on-device-catalog',
      configureServer(server) {
        server.middlewares.use('/NOTICES.txt', (_req, res) => {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(licenses)
        })
        server.middlewares.use('/local', (req, res, next) => {
          const file = req.url?.slice(1)
          if (!file || !data.includes(file)) return next()
          res.setHeader('Content-Type', 'application/gzip')
          res.end(readFileSync('server/data/' + file))
        })
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'NOTICES.txt', source: licenses })
        for (const file of data)
          this.emitFile({
            type: 'asset',
            fileName: 'local/' + file,
            source: readFileSync('server/data/' + file),
          })
      },
      writeBundle(output) {
        const dist = output.dir || 'dist'
        const files = readdirSync(dist, { recursive: true, withFileTypes: true })
          .filter((f) => f.isFile() && f.name !== 'sw.js')
          .map((f) =>
            resolve(f.parentPath, f.name)
              .slice(resolve(dist).length + 1)
              .replaceAll('\\', '/'),
          )
          .sort()
        const template = readFileSync('scripts/platform/service-worker.js', 'utf8')
        const hash = createHash('sha256').update(template)
        for (const name of files) hash.update(name).update(readFileSync(resolve(dist, name)))
        const rev = hash.digest('hex').slice(0, 16)
        const sw = template.replace('__FDD_REV__', rev).replace('/*__LIST__*/[]', JSON.stringify(files))
        return import('node:fs/promises').then((fs) => fs.writeFile(resolve(dist, 'sw.js'), sw))
      },
    },
  ],
  // Only the local meal planner enters the browser bundle. Provider secrets and
  // filesystem access remain in the Node build.
  resolve: { alias: [{ find: /^\.\/catalog-source$/, replacement: resolve('src/ondevice/source.ts') }] },
  define: { 'process.env.AMAP_WEB_KEY': 'undefined', 'process.env.NO_WEATHER': JSON.stringify('1') },
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/.data/**',
        '**/server/{access,api,store,index,network,catalog-source,application,embedded}.ts',
        '**/tmp/**',
        '**/output/**',
      ],
    },
  },
})
