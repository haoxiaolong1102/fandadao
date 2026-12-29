// Loaded only in the disposable test process. Exercise the real cookie check and HTTP handler.
'use strict'
const request = globalThis.fetch
globalThis.fetch = async (input, options) => {
  if (input !== 'https://heliuai.com/fandadao/health.json') return request(input, options)
  if (options?.redirect !== 'error' || options?.body || options?.headers)
    throw Error('Unexpected health check')
  return Response.json({ app: 'fandadao', identity: 'heliu' })
}
