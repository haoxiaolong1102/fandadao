// One immutable cache per asset set. Never persist API data, redirects, HTML
// carrying invitations, sign-in pages or requests for other Heliu products.
const scope = new URL(self.registration.scope)
const prefix = 'fdd:' + scope.pathname + ':'
const cacheName = prefix + '__FDD_REV__'
const urls = new Set((/*__LIST__*/[]).map(file=>new URL(file,scope.href).href))
const index = new URL('index.html',scope).href
self.addEventListener('install', event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 try {
  await cache.addAll([...urls].map(url=>new Request(url,{cache:'reload',credentials:'omit',redirect:'error'})))
 }catch(error){await caches.delete(cacheName);throw error}
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==cacheName) await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'|| req.headers.has('range')) return
 const url=new URL(req.url)
 if(url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return
 const shell=req.mode==='navigate' && (url.pathname===scope.pathname || url.pathname===scope.pathname+'index.html')
 const key=shell?index:req.url
 if(!urls.has(key))return
 event.respondWith((async()=>{
   const cache=await caches.open(cacheName)
   return (await cache.match(key))||fetch(req)
 })())
})
