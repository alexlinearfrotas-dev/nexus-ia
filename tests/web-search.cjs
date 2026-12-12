const {chromium,devices}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const {searchHandler}=await import('../supabase/functions/nexus-search/handler.mjs');
 let calls=[],grant=true,upstream=true;
 const base='https://supabase.example',json=(body,status=200)=>Response.json(body,{status}),now=()=>new Date('2026-12-12T02:10:00Z');
 const id='d4a22329-e5d6-4bb6-8b3a-2f35f5b37b9a';
 const payload={answer:'A organização anunciou a atualização.',sourceCount:1,checkedAt:now().toISOString()};
 const fetcher=(url,o)=>{
  calls.push([url,o]);
  if(url===base+'/auth/v1/user')return json({id,email_confirmed_at:now().toISOString()});
  if(url===base+'/rest/v1/rpc/nexus_reserve_search')return json(grant);
  if(url==='https://api.exa.ai/search')return upstream?json({output:{content:payload.answer+' https://www.gov.br/exemplo'},results:[{title:'Ato oficial',url:'https://www.gov.br/exemplo',content:'Trecho de teste'},{title:'Inseguro',url:'javascript:alert(1)'},{title:'IP',url:'https://127.0.0.1/foo'}]}):json({},502);
  throw Error('Unexpected outbound '+url);
 };
 const head={authorization:'Bearer test',origin:'https://alexlinearfrotas-dev.github.io','content-type':'application/json'};
 const rq=(query,headers=head)=>new Request('https://test.example/search',{method:'POST',headers,body:JSON.stringify({query})});
 const opts={base,anon:'fake-pub',service:'fake-service',key:'fake-key',fetcher,now};
 const enabled=searchHandler({...opts,enabled:true});
 assert.equal((await searchHandler(opts)(rq('Quais as notícias de hoje?'))).status,503);assert.equal(calls.length,0);
 assert.equal((await enabled(rq('Quais as notícias de hoje?',{...head,authorization:''}))).status,401);assert.equal(calls.length,0);
 assert.equal((await enabled(rq('Quais as notícias de hoje?',{...head,origin:'https://bad.example'}))).status,403);assert.equal(calls.length,0);
 assert.equal((await enabled(rq('Pesquise alguém: pessoa@example.com'))).status,400);assert.equal(calls.length,1);
 grant=false;assert.equal((await enabled(rq('Quais as notícias de hoje?'))).status,429);assert.equal(calls.length,3);
 grant=true;upstream=false;assert.equal((await enabled(rq('Quais as notícias de hoje?'))).status,502);assert.equal(calls.length,6);
 upstream=true;const final=await enabled(rq('Quais as notícias de hoje?'));assert.equal(final.status,200);assert.deepEqual(await final.json(),{...payload,provider:'Exa'});
 assert.equal(calls.length,9);const providerBody=JSON.parse(calls.at(-1)[1].body);
 assert.equal(providerBody.type,'auto');assert.equal(providerBody.numResults,5);assert.equal(providerBody.userLocation,'BR');assert.equal(providerBody.outputSchema.type,'text');assert.deepEqual(providerBody.contents,{highlights:true});
 assert.equal(calls.at(-1)[1].headers['x-api-key'],'fake-key');assert.equal(calls.at(-2)[1].headers.authorization,'Bearer fake-service');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/preview-chromium',args:['--no-sandbox']});
 try{
  let priced=false,staleQuote=false;
  const p=await browser.newPage({...devices['Pixel 7'],viewport:{width:360,height:720},serviceWorkers:'block'}), posts=[], ordinary=[], errors=[];
  p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='nexus.test'&&u.pathname==='/conta.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync('conta.html','utf8')});
   if(!u.hostname.endsWith('.supabase.co'))return r.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
   const j=(a)=>r.fulfill({status:200,headers,json:a});
   if(u.pathname==='/functions/v1/nexus-search'){
    if(r.request().method()==='GET')return j({enabled:true});
    posts.push(r.request().postDataJSON());return j(priced?{...payload,answer:staleQuote?'O Ibovespa fechou em 143.250,40 pontos, em queda de 0,84%.':'Em 11/12/2026, o Ibovespa fechou em 143.250,40 pontos, em queda de 0,84%.\nO próximo pregão será em 14/12/2026.'}:payload);
   }
   if(u.pathname.endsWith('/nexus-chat')){
    const data=r.request().postDataJSON();
    if(data.action==='status')return j({enabled:true}); ordinary.push(data);return j({answer:'Resposta comum do piloto.'})
   }
   if(u.pathname==='/auth/v1/token')return j({access_token:'dummy',refresh_token:'dummy-ref',expires_in:3600});
   if(u.pathname==='/auth/v1/user')return j({id,email:'teste@example.invalid',email_confirmed_at:'2026-12-12',app_metadata:{}});
   if(u.pathname==='/rest/v1/nexus_conversations'&&r.request().method()==='POST')return j([{id:'mock-saved',title:'Teste',...r.request().postDataJSON()}]);
   return j([]);
  });
  await p.goto('https://nexus.test/conta.html');
  await p.locator('#email').fill('teste@example.invalid');await p.locator('#pass').fill('ficticia-321ok');await p.locator('#authSubmit').click();
  await p.waitForFunction(()=>!document.querySelector('#plus').disabled&&document.querySelector('#private').hidden===false);
  priced=true;
  await p.locator('#message').fill('Como está a bolsa de valores hj?');await p.locator('#webPlanned').waitFor();
  await p.locator('#askAI').click();await p.getByRole('region',{name:'Dados do Ibovespa'}).waitFor();
  assert.match(await p.locator('.web-market-points').textContent(),/143.250,4 pontos/);
  assert.match(await p.locator('.web-market-change').textContent(),/-0,84%/);
  assert.match(await p.locator('.web-market-card .muted').textContent(),/11 de dez/);
  priced=false;

  assert.equal(posts.length,1);assert.match(posts[0].query,/Ibovespa da B3 hoje.*último fechamento com data/);
  assert.equal(await p.locator('.web-result a').count(),0);assert.equal(ordinary.length,0);
  await p.locator('#plus').click();
  await p.locator('#webAutoLabel').getByText('Pesquisa automática: ativada',{exact:true}).waitFor();
  await p.locator('#plus').click();
  await p.locator('#message').fill('Qual a previsão para hj?');await p.locator('#webPlanned').waitFor();
  await p.locator('#askAI').click();await p.waitForFunction(()=>!document.querySelector('#message').disabled);
  assert.deepEqual(posts[1],{query:'Qual a previsão para hoje?'});
  const assertNormal=async(q,skip=false)=>{
   await p.locator('#message').fill(q);
   if(skip)await p.locator('#webSkipOnce').click();else assert.equal(await p.locator('#webPlanned').isVisible(),false);
   await p.locator('#askAI').click();await p.waitForFunction(()=>!document.querySelector('#message').disabled);
   assert.equal(posts.length,2);assert.equal(ordinary.at(-1).message,q);
  };
  await assertNormal('Escreva um texto sobre as notícias de hoje?');
  await assertNormal('Qual a notícia de hoje para contato@example.com?');
  await assertNormal('Qual o placar de hoje?',true);
  priced=true;staleQuote=true;await p.locator('#message').fill('Como está a bolsa hoje?');await p.locator('#askAI').click();
  await p.getByText(/Não encontrei uma cotação recente/).waitFor();assert.equal(await p.locator('.web-market-card').count(),0);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
 console.log('OK: flag, sessão, origem, privacidade, cota, sem retry, fontes HTTPS, consentimento, auto e bypass no Android simulado.');
})().catch(e=>{console.error(e);process.exitCode=1});
