/* Cache somente recursos públicos estáticos; nunca contas ou API. */
const CACHE='nexus-public-v3';
const INBOX='nexus-share-inbox-v1';
const SHARE_PATH=new URL('./share-inbox',self.registration.scope).href;
const assets=['./','./index.html','./manifest.webmanifest','./icon.svg','./icons/nexus-192.png','./icons/nexus-512.png','./icons/nexus-maskable-512.png'];
const allowed=new Set(assets.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('nexus-public-')&&key!==CACHE)await caches.delete(key);await cleanupInbox();await self.clients.claim()})()));

async function cleanupInbox(){try{const c=await caches.open(INBOX);for(const key of await c.keys()){const r=await c.match(key);let expired=true;try{const meta=JSON.parse(decodeURIComponent(r.headers.get('x-nexus-share')||''));expired=!Number.isFinite(meta.expires)||Date.now()>meta.expires}catch{}if(expired)await c.delete(key)}}catch{}}
function normalizeShared(form){const files=form.getAll('files').filter(x=>typeof x==='object'&&x!==null&&typeof x.size==='number'&&x.size>0);if(files.length>1)return {error:'multiple'};const file=files[0]||null;let mime='';if(file){if(file.size>2097152)return {error:'size'};mime=(file.type||'').toLowerCase();if(!mime||mime==='application/octet-stream'){const name=String(file.name||'');mime=/\.pdf$/i.test(name)?'application/pdf':/\.jpe?g$/i.test(name)?'image/jpeg':/\.png$/i.test(name)?'image/png':/\.webp$/i.test(name)?'image/webp':''}if(!['application/pdf','image/jpeg','image/png','image/webp'].includes(mime))return {error:'type'}}const text=['title','text','url'].map(k=>typeof form.get(k)==='string'?form.get(k).trim():'').filter(Boolean).join('\n').slice(0,3000);if(!file&&!text)return {error:'empty'};return {file,mime,text}}
function redirectShare(hash){return Response.redirect(new URL('./conta.html#'+hash,self.registration.scope).href,303)}
async function acceptShare(req){try{const declared=Number(req.headers.get('content-length')||0);if(declared>2300000)return redirectShare('share-error=size');const data=normalizeShared(await req.formData());if(data.error)return redirectShare('share-error='+data.error);await cleanupInbox();const cache=await caches.open(INBOX);const token=crypto.randomUUID();const key=new URL('./__local_share/'+token,self.registration.scope).href;const meta={name:data.file?String(data.file.name||'arquivo').slice(0,180):'',mime:data.mime,text:data.text,expires:Date.now()+600000};const headers={'Cache-Control':'no-store','Content-Type':data.mime||'application/octet-stream','x-nexus-share':encodeURIComponent(JSON.stringify(meta))};await cache.put(key,new Response(data.file||'',{headers}));return redirectShare('share='+token)}catch{return redirectShare('share-error=failed')}}

self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method==='POST'&&req.url===SHARE_PATH){event.respondWith(acceptShare(req));return;}
 if(req.method!=='GET'||!allowed.has(req.url)||req.headers.has('authorization'))return;
 event.respondWith((async()=>{try{const response=await fetch(req);if(response.ok&&response.type==='basic'&&!response.redirected){const cache=await caches.open(CACHE);await cache.put(req,response.clone())}return response}catch(error){const cached=await caches.match(req,{cacheName:CACHE});if(cached)return cached;throw error}})());
});
