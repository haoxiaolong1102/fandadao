import express, { type Request } from 'express'
import { resolve } from 'node:path'
import api, { handleError } from './api'
import type { localAccess } from './network'

export interface Cloud {
  account: (request: Request) => Promise<string | undefined>
  root: string
}
export function application(production = true, lan: ReturnType<typeof localAccess> = null, cloud?: Cloud) {
  const app = express()
  app.disable('x-powered-by')
  app.locals.dineCloud = cloud
  if (cloud || process.env.PUBLIC_URL?.startsWith('https://')) app.set('trust proxy', 'loopback')
  app.use((req, res, next) => {
    if (
      lan &&
      (!lan.accept(req.socket.remoteAddress ?? '') ||
        !['127.0.0.1', 'localhost', lan.address].includes(req.hostname))
    )
      return void res.status(403).send('仅供同一局域网内访问')
    if (
      !lan &&
      !cloud &&
      !process.env.PUBLIC_URL &&
      !['127.0.0.1', 'localhost', '[::1]', process.env.HOST].includes(req.hostname)
    )
      return void res.status(403).send('无效的访问地址')
    if (
      !cloud &&
      process.env.PUBLIC_URL &&
      !lan &&
      ![new URL(process.env.PUBLIC_URL).hostname, 'localhost', '127.0.0.1'].includes(req.hostname)
    )
      return void res.status(403).send('无效的访问地址')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()')
    if (production)
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'",
      )
    next()
  })
  app.get('/health.json', (req, res) => {
    const origin = req.headers.origin
    if (cloud && (origin === 'https://appassets.androidplatform.net' || origin === 'fdd-app://local'))
      res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Cache-Control', 'no-store')
    res.json({
      app: 'fandadao',
      version: '1.1.1',
      identity: cloud ? 'heliu' : app.locals.desktop ? 'desktop' : 'local',
    })
  })
  app.use('/api', express.json({ limit: '24kb', inflate: false }), api, handleError)
  if (production) {
    const root =
      cloud?.root ||
      (process.env.DINE_BUNDLE_DIR ? resolve(process.env.DINE_BUNDLE_DIR, 'www') : resolve('dist'))
    app.use(
      express.static(root, {
        index: 'index.html',
        redirect: false,
        dotfiles: 'deny',
        setHeaders: (r, file) => {
          r.setHeader(
            'Cache-Control',
            file.endsWith('.html') || file.endsWith('sw.js')
              ? 'no-cache'
              : 'public, max-age=0, must-revalidate',
          )
          if (file.endsWith('.webmanifest')) r.setHeader('Content-Type', 'application/manifest+json')
        },
      }),
    )
    app.use((_req, res) => {
      res.status(404).send('页面不存在')
    })
    app.use(handleError)
  }
  return app
}
