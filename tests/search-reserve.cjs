const {chromium,devices}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
const {searchHandler}=await import('../supabase/functions/nexus-search/handler.mjs');
const host='https://alexlinearfrotas-dev.github.io',base='https://test.supabase.co',q='Pesquise na web o impacto da missão DART sobre Dimorphos';
const req=(body,method='POST',opts={})=>new Request(host+'/fake',{method,headers:{Origin:host,Authorization:'Bearer fake-user','Content-Type':'application/json',...opts.headers},...(method==='POST'?{body:JSON.stringify(body)}:{}),signal:opts.signal});
const initial={base,anon:'fake-anon',service:'fake-service',key:'fake-exa',enabled:true,reserveEnabled:true,reserveKey:'fake-tavily',now:()=>new Date('2026-12-12T12:00:00Z')};
const exa='https://api.exa.ai/search',tavily='https://api.tavily.com/search';
const known={url:'https://www.nasa.gov/dart',title:'DART — NASA',content:'A missão alterou a órbita da lua do asteroide. https://example.org/unwanted'};
const opt={query:q,reserve:'tavily-v1'};
const variant=async(change={},calls=[])=>{
 const {path=opt,method='POST',quota=true,primary=429,backup=200,cfg={},sources=[known],options}=change;
 const fetcher=async(url,o)=>{
  calls.push({url,o});
  if(url===base+'/auth/v1/user')return Response.json({id:'d4a22329-e5d6-4bb6-8b3a-2f35f5b37b9a',email_confirmed_at:'2026-12-12'});
  if(url.endsWith('/rpc/nexus_reserve_search'))return Response.json(quota);
  if(url.includes('/nexus_search_daily?'))return Response.json([{calls:5}]);
  if(url===exa){
   if(primary==='network')throw Error('upstream failure');
   return Response.json({output:{content:'Resposta primária.'},results:[known]}, {status:primary});
  }
  if(url===tavily)return Response.json({answer:'Não usar a resposta gerada',results:sources},{status:backup});
  throw Error('Net should never reach '+url);
 };
 const r=await searchHandler({...initial,...cfg,fetcher})(req(path,method,options));
 return {status:r.status,body:await r.json(),providers:calls.filter(c=>[exa,tavily].includes(c.url))};
};
const success=await variant();
assert.equal(success.status,200);assert.equal(success.body.provider,'Tavily');assert.equal(success.body.sourceCount,1);
assert.match(success.body.answer,/NASA.*órbita/);assert.doesNotMatch(success.body.answer,/https?:|Não usar/);
assert.deepEqual(success.providers.map(c=>c.url),[exa,tavily]);
const r=success.providers[1].o;
assert.equal(r.headers.authorization,'Bearer fake-tavily');
assert.deepEqual(JSON.parse(r.body),{query:q,topic:'general',search_depth:'basic',max_results:3,auto_parameters:false,include_answer:false,include_raw_content:false,include_images:false,safe_search:true});
for(const change of [
 {cfg:{reserveEnabled:false}}, {cfg:{reserveKey:''}}, {path:{query:q}}, {primary:200},{primary:400},{primary:401},{primary:403},
 {path:{...opt,query:'Como está o Ibovespa hoje?'}},
 {path:{...opt,query:'Onde comer em São Paulo?'}},
 {path:{...opt,query:'Quanto custa um fogão hoje?'}},
 {path:{...opt,query:'Cotação do dólar'}},
])assert.deepEqual((await variant(change)).providers.map(c=>c.url),[exa]);
for(const change of [{quota:false},{path:{...opt,query:'Pesquise o CPF de pessoa@example.com'}},{path:{...opt,history:'privado'}},{path:{...opt,reserve:true}},{options:{headers:{Authorization:''}}}])assert.deepEqual((await variant(change)).providers,[]);
assert.deepEqual((await variant({method:'GET'})).body,{enabled:true,reserve:'Tavily'});
assert.deepEqual((await variant({method:'GET',cfg:{reserveEnabled:false}})).body,{enabled:true});
assert.equal((await variant({primary:'network'})).status,200);
assert.equal((await variant({primary:503,backup:429})).body.code,'NEXUS_SEARCH_RESERVE_UNAVAILABLE');
assert.equal((await variant({sources:[{...known,url:'http://127.0.0.1/'},{...known,content:'Sim'}]})).body.code,'NEXUS_SEARCH_RESERVE_UNAVAILABLE');
const abort=new AbortController();abort.abort();
assert.equal((await variant({options:{signal:abort.signal}})).providers.length,1);
console.log('OK: respostas mock, cota, escopo, privacidade e ativação da reserva.');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/preview-chromium',args:['--no-sandbox']});
try{
 const p=await browser.newPage({...devices['Pixel 7'],viewport:{width:370,height:740},serviceWorkers:'block'}),posted=[],messages=[];
 let allowed=false, acceptConsent=true;
 p.on('dialog',d=>{messages.push(d.message());return acceptConsent?d.accept():d.dismiss()});
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
 await p.route('**/*',r=>{
  const u=new URL(r.request().url()),j=json=>r.fulfill({status:200,headers,json});
  if(u.origin==='https://nexus.test'&&u.pathname==='/conta.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync('conta.html','utf8')});
  if(u.origin==='https://nexus.test'&&u.pathname==='/nexus-version.json')return j(JSON.parse(fs.readFileSync('nexus-version.json','utf8')));
  if(!u.hostname.endsWith('.supabase.co'))return r.abort();
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
  if(u.pathname==='/auth/v1/token')return j({access_token:'fake',refresh_token:'fixture',expires_in:3600});
  if(u.pathname==='/auth/v1/user')return j({id:'d4a22329-e5d6-4bb6-8b3a-2f35f5b37b9a',email:'tester@example.invalid',email_confirmed_at:'2026-12-12',app_metadata:{}});
  if(u.pathname.endsWith('/nexus-chat'))return j({enabled:true});
  if(u.pathname.endsWith('/nexus-search')){
   if(r.request().method()==='GET')return j(allowed?{enabled:true,reserve:'Tavily'}:{enabled:true});
   const data=r.request().postDataJSON();posted.push(data);
   return j(data.reserve?success.body:{...success.body,provider:'Exa',answer:'Resposta primária.'});
  }
  return j([]);
 });
 await p.goto('https://nexus.test/conta.html');
 await p.locator('#email').fill('tester@example.invalid');await p.locator('#pass').fill('senha-ficticia');await p.locator('#authSubmit').click();
 await p.locator('#message').fill(q);
 const pilot=async()=>{if(!await p.locator('#webReserveMode').isVisible())await p.locator('#plus').click();await p.locator('#webReserveMode').click()};
 await pilot();
 await p.getByText('A busca reserva não está disponível.',{exact:true}).last().waitFor();
 assert.equal(messages.length,0);assert.equal(posted.length,0);
 allowed=true;acceptConsent=false;
 await pilot();
 await p.waitForTimeout(150);
 assert.equal(messages.length,1);assert.match(messages[0],/Exa.*Tavily/);assert.equal(posted.length,0);
 acceptConsent=true;await pilot();
 await p.getByText('Exa · Tavily se necessário',{exact:true}).waitFor();assert.equal(posted.length,0);
 await p.locator('#askAI').click();await p.getByText('Trechos da busca reserva',{exact:true}).waitFor();
 assert.deepEqual(posted,[{query:q,reserve:'tavily-v1'}]);assert.match(await p.locator('.web-result').innerText(),/Tavily/);
 await p.locator('#message').fill(q);await p.locator('#askAI').click();await p.getByText('Resposta primária.',{exact:true}).waitFor();
 assert.deepEqual(posted[1],{query:q});
 await p.locator('#message').fill(q);await pilot();
 await p.getByText('Exa · Tavily se necessário',{exact:true}).waitFor();
 const changed='Pesquise na web a história do rádio no Brasil';
 await p.locator('#message').fill(changed);await p.locator('#askAI').click();
 await p.waitForFunction(()=>document.querySelector('.web-result')?.textContent.includes('história do rádio'));
 assert.deepEqual(posted[2],{query:changed});
}finally{await browser.close()}
console.log('OK: piloto desligado e consentimento por pergunta no Android com provedores simulados.');
})().catch(e=>{console.error(e);process.exitCode=1});
