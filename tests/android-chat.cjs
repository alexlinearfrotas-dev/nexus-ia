const {chromium,devices}=require('playwright'), assert=require('node:assert/strict'), http=require('node:http'), fs=require('node:fs');
const server=http.createServer((q,r)=>{const n=new URL(q.url,'http://localhost').pathname;if(!/^\/[\w.\/-]+$/.test(n)||n.includes('..')){r.writeHead(404);return r.end()}
try{const data=fs.readFileSync('.'+n);r.writeHead(200,{'Content-Type':n.endsWith('.html')?'text/html; charset=utf-8':n.endsWith('.js')?'text/javascript':n.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});r.end(data)}catch{r.writeHead(404);r.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/preview-chromium',args:['--no-sandbox']});
try{
const ctx=await browser.newContext({...devices['Pixel 7'],viewport:{width:360,height:680},deviceScaleFactor:1,serviceWorkers:'block',colorScheme:'dark'});
const p=await ctx.newPage(), errors=[], calls=[],writes=[];
p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.dismiss());p.setDefaultTimeout(6500);
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,apikey,content-type,prefer','access-control-allow-methods':'GET,POST,OPTIONS,DELETE,PATCH'};
const id='11000000-0000-4000-8000-000000000001';
let row={id,title:'Obra de teste',messages:[{role:'user',content:'Considere obras fictícias.'},{role:'assistant',content:'Contexto de teste.'},{role:'user',content:'Faça um RDO curto.'},{role:'assistant',content:'Primeira resposta do RDO.'},{role:'user',content:'[Anexo: teste.pdf]\nResuma.'},{role:'assistant',content:'Resumo fictício do anexo.'}]},fail=false;
await ctx.route('**/*',async route=>{
 const q=route.request(),u=new URL(q.url());if(u.hostname==='localhost')return route.continue();if(!u.hostname.endsWith('.supabase.co'))return route.abort();
 if(q.method()==='OPTIONS')return route.fulfill({status:204,headers});
 const send=(json,status=200)=>route.fulfill({status,headers,json});
 if(u.pathname==='/functions/v1/nexus-chat'){const x=q.postDataJSON();if(x.action==='status')return send({enabled:true});calls.push(x);return fail?send({error:'Falha fictícia'},502):send({answer:'Nova resposta de teste '+calls.length,remaining:null});}
 if(u.pathname==='/rest/v1/nexus_conversations'){if(q.method()==='PATCH'){const x=q.postDataJSON();writes.push(x);row={...row,...x};}return send([row]);}
 if(u.pathname==='/rest/v1/nexus_assistant_preferences')return send([{bot_name:'Meu Assistente'}]);
 if(u.pathname==='/functions/v1/nexus-profiles')return send({role:'client'});
 return send({'/auth/v1/token':{access_token:'fake-token',refresh_token:'fake-refresh',expires_in:3600},'/auth/v1/user':{id:'fake-account',email:'teste@example.invalid',app_metadata:{},email_confirmed_at:'2026-12-12'}}[u.pathname]??[]);
});
await p.goto('http://localhost:'+server.address().port+'/conta.html?v=4.21');
await p.locator('#email').fill('teste@example.invalid');await p.locator('#pass').fill('senha-ficticia');await p.locator('#login button[type=submit]').click();
await p.locator('#mobileGuriTab').getByText('Meu Assistente').waitFor();
await p.locator('#menu').click();await p.getByRole('button',{name:'Obra de teste',exact:true}).click();
await p.locator('#mobileGuriTab').click();await p.locator('#guriDialog[open]').waitFor();await p.locator('#guriNavHome').click();await p.locator('#guriDialog').waitFor({state:'hidden'});
assert.equal(calls.length,0);
const retry=p.getByRole('button',{name:'Tentar de novo',exact:true}).nth(1);
assert.equal(await p.locator('[data-chat-message="5"]').getByRole('button',{name:'Tentar de novo'}).count(),0);
await p.locator('#message').fill('Rascunho protegido');
await retry.click();assert.equal(await p.locator('#message').inputValue(),'Rascunho protegido');assert.equal(calls.length,0);
await p.locator('#message').fill('');
await retry.click();await p.getByText('Nova resposta de teste 1').waitFor();
assert.equal(calls[0].message,'Faça um RDO curto.');assert.deepEqual(calls[0].history.map(x=>x.content),['Considere obras fictícias.','Contexto de teste.']);
await p.waitForFunction(()=>!document.querySelector('#mobileGuriTab').disabled);
assert.equal(writes[0].messages.length,8);assert.equal(writes[0].messages[3].content,'Primeira resposta do RDO.');
await p.locator('[data-chat-message="2"]').getByRole('button',{name:'Editar pergunta'}).click();assert.equal(calls.length,1);
assert.equal(await p.locator('#message').inputValue(),'Faça um RDO curto.');
await p.locator('#message').fill('Faça um RDO de montagem.');await p.locator('#askAI').click();
await p.getByText('Nova resposta de teste 2').waitFor();await p.waitForFunction(()=>!document.querySelector('#mobileGuriTab').disabled);
assert.equal(writes[1].messages.length,10);
fail=true;await retry.click();await p.locator('#chatStatus').getByText('Falha fictícia').waitFor();
assert.equal(await p.locator('#message').inputValue(),'Faça um RDO curto.');assert.equal(writes.length,2);
assert.equal(await p.locator('#mobileGuriTab').isVisible(),true);
assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
await p.emulateMedia({colorScheme:'light'});assert.equal(await p.locator('#mobileGuriTab').isVisible(),true);
await p.setViewportSize({width:1180,height:800});await p.locator('#mobileGuriTab').waitFor({state:'hidden'});
assert.deepEqual(errors,[]);console.log('OK: menu Android persistente, nome, temas, desktop, edição, retry, contexto, rascunho, falha, preservação do histórico e isolamento de anexos.');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
