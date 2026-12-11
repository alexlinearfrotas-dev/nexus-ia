/* Cache somente recursos públicos estáticos; nunca contas ou API. */
const CACHE='nexus-public-v2';
const assets=['./','./index.html','./manifest.webmanifest','./icon.svg','./icons/nexus-192.png','./icons/nexus-512.png','./icons/nexus-maskable-512.png'];
const allowed=new Set(assets.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('nexus-public-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!allowed.has(req.url)||req.headers.has('authorization'))return;
 event.respondWith((async()=>{try{const response=await fetch(req);if(response.ok&&response.type==='basic'&&!response.redirected){const cache=await caches.open(CACHE);await cache.put(req,response.clone())}return response}catch(error){const cached=await caches.match(req,{cacheName:CACHE});if(cached)return cached;throw error}})());
});
