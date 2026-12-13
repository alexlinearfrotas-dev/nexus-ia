const {chromium,devices}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const {searchHandler}=await import('../supabase/functions/nexus-search/handler.mjs');
 let calls=[],grant=true,upstream=true,marketOutput=null,fixtureVisual=null,offerFixture=null,todayCount=5,dailyStatus=200,upstreamStatus=200;
 const official='https://www.b3.com.br/cotacao', other='https://example.org/semana';
 const placePage='https://bistrodeteste.example.com/unidade', placeVisual='https://bistrodeteste.example.com/fachada.png';
 const ground=(fields,cite=official)=>fields.map(field=>({field,confidence:'high',citations:[{url:cite}]}));
 const fixture=(fields, extras=[])=>({content:fields,grounding:[...ground(Object.keys(fields)),...extras]});
 const context='As fontes associaram o recuo à queda do petróleo e à cautela com decisões sobre juros.';
 const closing={quoteDate:'2026-12-11',points:143250.4,state:'close',dayChangePercent:-.84,sessionContext:context};
 const marketText='Como está a bolsa de valores hj?';
 const base='https://supabase.example',json=(body,status=200)=>Response.json(body,{status}),now=()=>new Date('2026-12-12T02:10:00Z');
 const id='d4a22329-e5d6-4bb6-8b3a-2f35f5b37b9a';
 const payload={answer:'A organização anunciou a atualização.',sourceCount:1,checkedAt:now().toISOString()};
 const fetcher=(url,o)=>{
  calls.push([url,o]);
  if(url===base+'/auth/v1/user')return json({id,email_confirmed_at:now().toISOString()});
  if(url===base+'/rest/v1/rpc/nexus_reserve_search')return json(grant);
  if(url.startsWith(base+'/rest/v1/nexus_search_daily?')){
   const q=new URL(url).searchParams;
   assert.deepEqual(Object.fromEntries(q),{select:'calls',user_id:'eq.'+id,usage_day:'eq.2026-12-11',limit:'1'});
   assert.equal(o.headers.authorization,'Bearer fake-service');
   return json([{calls:todayCount}],dailyStatus);
  }
  if(url==='https://api.exa.ai/search'&&upstreamStatus!==200)return json({privateVendorDetail:'Do not expose'},upstreamStatus);
  if(url==='https://api.exa.ai/search'&&offerFixture)return json(offerFixture);
  if(url==='https://api.exa.ai/search'&&marketOutput)return json({output:marketOutput,results:[{title:'B3',url:official},{title:'Resumo da semana',url:other},{title:'Bistrô de teste - unidade',url:placePage,image:fixtureVisual??placeVisual}]});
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
 grant=false;const capped=await enabled(rq('Quais as notícias de hoje?'));assert.equal(capped.status,429);
 assert.equal((await capped.json()).code,'NEXUS_SEARCH_DAILY_LIMIT');assert.equal(calls.length,4);
 grant=true;upstream=false;assert.equal((await enabled(rq('Quais as notícias de hoje?'))).status,502);assert.equal(calls.length,7);
 upstream=true;const final=await enabled(rq('Quais as notícias de hoje?'));assert.equal(final.status,200);assert.deepEqual(await final.json(),{...payload,provider:'Exa'});
 assert.equal(calls.length,10);const providerBody=JSON.parse(calls.at(-1)[1].body);
 assert.equal(providerBody.type,'auto');assert.equal(providerBody.numResults,5);assert.equal(providerBody.userLocation,'BR');assert.equal(providerBody.outputSchema.type,'text');assert.deepEqual(providerBody.contents,{highlights:true});
 assert.equal(calls.at(-1)[1].headers['x-api-key'],'fake-key');assert.equal(calls.at(-2)[1].headers.authorization,'Bearer fake-service');
 grant=false;todayCount=1;
 const pilot=await enabled(rq('Quais as notícias de hoje?'));
 assert.equal((await pilot.json()).code,'NEXUS_SEARCH_PILOT_LIMIT');
 todayCount=5;dailyStatus=503;
 const unavailable=await enabled(rq('Quais as notícias de hoje?'));
 assert.equal((await unavailable.json()).code,'NEXUS_SEARCH_PILOT_LIMIT');
 grant=true;dailyStatus=200;
 for(const status of [402,429]){
  upstreamStatus=status;const n=calls.length;
  const refusal=await enabled(rq('Quais as notícias de hoje?'));assert.equal(refusal.status,429);
  const body=await refusal.json();assert.equal(body.code,'NEXUS_SEARCH_PROVIDER_LIMIT');assert.equal(body.privateVendorDetail,undefined);
  assert.equal(calls.slice(n).filter(c=>c[0]==='https://api.exa.ai/search').length,1);
  assert.equal(calls.slice(n).filter(c=>c[0].includes('/nexus_search_daily')).length,0);
 }
 upstreamStatus=200;
 const saturday=()=>new Date('2026-12-12T15:00:00Z');
 const marketHandler=searchHandler({...opts,now:saturday,enabled:true});
 marketOutput=fixture(closing);
 const authenticated=await marketHandler(new Request('https://test.example/search',{method:'GET',headers:head}));
 assert.deepEqual(await authenticated.json(),{enabled:true});
 const marketReply=await (await marketHandler(rq(marketText))).json();
 assert.deepEqual(marketReply.market,{quoteDate:'2026-12-11',points:143250.4,state:'close',marketTime:null,variation:-.84,context});
 assert.equal(marketReply.answer,'');
 const sentMarket=JSON.parse(calls.at(-1)[1].body);
 assert.equal(sentMarket.outputSchema.type,'object');assert.match(sentMarket.outputSchema.description,/2026-12-12/);
 assert.equal(sentMarket.type,'auto');assert.deepEqual(sentMarket.contents,{highlights:true});
 marketOutput={content:{...closing,dayChangePercent:.52},grounding:[...ground(['quoteDate','points','state']),...ground(['dayChangePercent'],other)]};
 assert.equal((await (await marketHandler(rq(marketText))).json()).market.variation,null);
 marketOutput={content:closing,grounding:[...ground(['quoteDate','points','state','dayChangePercent']),...ground(['sessionContext'],other)]};
 assert.equal((await (await marketHandler(rq(marketText))).json()).market.context,undefined);
 marketOutput.content={...closing,contextDate:'2026-12-11'};
 marketOutput.grounding.push(...ground(['contextDate'],other));
 assert.equal((await (await marketHandler(rq(marketText))).json()).market.context,context);
 marketOutput.content.contextDate='2026-12-10';
 assert.equal((await (await marketHandler(rq(marketText))).json()).market.context,undefined);
 marketOutput=fixture({...closing,sessionContext:'As ações de um banco caíram 4,50% neste pregão.'});
 assert.equal((await (await marketHandler(rq(marketText))).json()).market.context,undefined);
 marketOutput=fixture({...closing,quoteDate:'2026-12-07'});
 assert.equal((await (await marketHandler(rq(marketText))).json()).market,null);
 marketOutput=fixture({...closing,quoteDate:'2026-12-12'});
 assert.equal((await (await marketHandler(rq(marketText))).json()).market,null);
 marketOutput=fixture({...closing,quoteDate:'2026-12-14'});
 assert.equal((await (await marketHandler(rq(marketText))).json()).market,null);
 for(const [day,last] of [['2026-12-24','2026-12-23'],['2026-12-25','2026-12-23'],['2026-12-26','2026-12-23'],['2027-01-01','2026-12-30'],['2027-02-09','2027-02-05']]){
  const holiday=searchHandler({...opts,now:()=>new Date(day+'T16:00:00Z'),enabled:true});
  marketOutput=fixture({...closing,quoteDate:last});
  assert.equal((await (await holiday(rq(marketText))).json()).market.quoteDate,last);
  assert.match(JSON.parse(calls.at(-1)[1].body).outputSchema.description,new RegExp('Sem pregão.*'+last));
  marketOutput=fixture({...closing,quoteDate:day,state:'intraday',marketTime:'12:30'});
  assert.equal((await (await holiday(rq(marketText))).json()).market,null);
  marketOutput=fixture({...closing,quoteDate:day,state:'close'});
  assert.equal((await (await holiday(rq(marketText))).json()).market,null);
 }
 const friday=searchHandler({...opts,now:()=>new Date('2026-12-11T16:00:00Z'),enabled:true});
 marketOutput=fixture({quoteDate:'2026-12-11',points:143250.4,state:'intraday',marketTime:'12:32',previousClose:142621});
 const intraday=(await (await friday(rq(marketText))).json()).market;
 assert.equal(intraday.state,'intraday');assert.equal(intraday.marketTime,'12:32');
 marketOutput.content.marketTime='15:00';
 assert.equal((await (await friday(rq(marketText))).json()).market,null);
 marketOutput=fixture(closing);marketOutput.grounding.find(g=>g.field==='state').confidence='low';
 assert.equal((await (await friday(rq(marketText))).json()).market,null);
 marketOutput={content:{nameOne:'Bistrô de teste',addressOne:'Rua Exemplo, 12, São Paulo',nameTwo:'Pizzaria sem evidência',addressTwo:'Rua Teste, 3, São Paulo'},grounding:[...ground(['nameOne','addressOne','nameTwo'],placePage),...ground(['addressTwo'],other)]};
 const diningReply=await (await marketHandler(rq('Onde comer em São Paulo?'))).json();
 assert.deepEqual(diningReply.places,[{name:'Bistrô de teste',address:'Rua Exemplo, 12, São Paulo',visual:{url:placeVisual,kind:'photo'}}]);
 assert.equal(diningReply.answer,'');
 for(const invalid of ['https://unknown.example.com/other.png','https://bistrodeteste.example.com/fachada.png?trk=abc','https://bistrodeteste.example.com/vector.svg']){
  fixtureVisual=invalid;
  const reply=await (await marketHandler(rq('Onde comer em São Paulo?'))).json();
  assert.equal(reply.places.length,1);assert.equal(reply.places[0].visual,undefined);
 }
 fixtureVisual=null;
 assert.equal((await (await marketHandler(rq('Onde encontrar barbearias e salões de cabelo em São Paulo?'))).json()).places?.length,1);
 marketOutput=null;
 const a='https://www.magazineluiza.com.br/produto/a',b='https://www.casasbahia.com.br/produto/b',c='https://www.fastshop.com.br/produto/c';
 const tvQuery='Onde comprar TV de 50 polegadas mais barata hoje?';
 offerFixture={output:{content:{modelOne:'50NEXUS50',priceOne:2199,modelTwo:'50NEXUS50',priceTwo:1999,modelThree:'50OUTRO40',priceThree:1550},grounding:[
  ...ground(['modelOne','priceOne'],a),...ground(['modelTwo','priceTwo'],b),...ground(['modelThree','priceThree'],c)]},results:[
  {url:a,title:'TV 50 polegadas 50NEXUS50',highlights:['Preço: R$ 2.199,00']},
  {url:b,title:'Smart TV 50 polegadas 50NEXUS50',highlights:['Por R$ 1.999,00 à vista']},
  {url:c,title:'Smart TV 50 polegadas 50OUTRO40',highlights:['R$ 1.550,00']},
 ]};
 const beforeSearch=calls.length, previewOffer=await (await enabled(rq(tvQuery))).json();
 assert.deepEqual(previewOffer.offers,[{model:'50NEXUS50',store:'Casas Bahia',price:1999},{model:'50NEXUS50',store:'Magalu',price:2199}]);
 assert.equal(calls.slice(beforeSearch).filter(x=>x[0]==='https://api.exa.ai/search').length,1);
 assert.equal(JSON.parse(calls.at(-1)[1].body).outputSchema.type,'object');
 assert.doesNotMatch(previewOffer.answer,/https?:|1.550/);
 offerFixture.results[1].highlights=['Por 10x de R$ 1.999,00'];
 assert.equal((await (await enabled(rq(tvQuery))).json()).offers.some(o=>o.store==='Casas Bahia'),false);
 offerFixture.results[1].highlights=['Por R$ 1.999,00'];offerFixture.output.grounding[3].citations=[{url:a}];
 assert.equal((await (await enabled(rq(tvQuery))).json()).offers.some(o=>o.store==='Casas Bahia'),false);
 assert.deepEqual((await (await enabled(rq('Qual preço de TV 55 polegadas hoje?'))).json()).offers,[]);
 offerFixture={output:{content:{modelOne:'CFO4N',priceOne:999,modelTwo:'CFO4N',priceTwo:1199},grounding:[...ground(['modelOne','priceOne'],a),...ground(['modelTwo','priceTwo'],b)]},results:[
  {url:a,title:'Fogão Consul CFO4N 4 bocas 127V',highlights:['Por R$ 999,00']},
  {url:b,title:'Fogão Consul CFO4N 4 bocas 220V',highlights:['Por R$ 1.199,00']},
 ]};
 const stove=await (await enabled(rq('Onde comprar fogão de 4 bocas mais barato?'))).json();
 assert.deepEqual(stove.offers,[{model:'CFO4N',price:999,store:'Magalu',variant:'127V'}]);
 offerFixture=null;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/preview-chromium',args:['--no-sandbox']});
 try{
  let priced=false,staleQuote=false,meshReads=0;
  const p=await browser.newPage({...devices['Pixel 7'],viewport:{width:360,height:720},serviceWorkers:'block'}), posts=[], ordinary=[], errors=[];
  p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='nexus.test'&&u.pathname==='/conta.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync('conta.html','utf8')});
   if(u.hostname==='nexus.test'&&u.pathname==='/data/br-municipios-ibge.json.gz'){meshReads++;return r.fulfill({contentType:'application/gzip',body:fs.readFileSync('data/br-municipios-ibge.json.gz')});}
   if(!u.hostname.endsWith('.supabase.co'))return r.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
   const j=(a)=>r.fulfill({status:200,headers,json:a});
   if(u.pathname==='/functions/v1/nexus-search'){
    if(r.request().method()==='GET')return j({enabled:true});
    posts.push(r.request().postDataJSON());if(/^Onde comprar TV de 50 polegadas/.test(posts.at(-1).query))return j(previewOffer);if(/^Onde (comer|encontrar) .*/i.test(posts.at(-1).query))return j(diningReply);return j(priced?{...marketReply,answer:staleQuote?'O Ibovespa fechou em 143.250,40 pontos, em queda de 0,84%.':'Alta semanal de 0,52%.',market:staleQuote?null:marketReply.market}:payload);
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
  await p.locator('#message').fill('Como está a bolsa de valores hoje');await p.locator('#webPlanned').waitFor();
  await p.locator('#askAI').click();await p.getByRole('region',{name:'Dados do Ibovespa'}).waitFor();
  assert.match(await p.locator('.web-market-points').textContent(),/143.250,4 pontos/);
  assert.match(await p.locator('.web-market-change').textContent(),/Variação no dia: -0,84%/);
  assert.match(await p.locator('.web-market-caption').textContent(),/Fechamento/);
  assert.doesNotMatch(await p.locator('.web-result').textContent(),/0,52%/);
  await p.getByText('Último fechamento do Ibovespa encontrado em queda.',{exact:true}).waitFor();
  await p.getByRole('heading',{name:'O que influenciou o pregão'}).waitFor();
  await p.getByText(context,{exact:true}).waitFor();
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
  priced=true;staleQuote=true;await p.locator('#message').fill('Quero saber como está a bolsa hoje');await p.locator('#webPlanned').waitFor();await p.locator('#askAI').click();
  await p.getByText(/Não encontrei uma cotação recente/).waitFor();assert.equal(await p.locator('.web-market-card').count(),0);
  assert.match(posts.at(-1).query,/Ibovespa da B3 hoje/);
  priced=false;
  await p.locator('#message').fill('Onde está mais barato comprar fogão hj?');await p.locator('#webPlanned').waitFor();
  await p.locator('#askAI').click();await p.getByText(payload.answer).waitFor();
  assert.deepEqual(posts.at(-1),{query:'Onde está mais barato comprar fogão hoje?'});
  assert.equal(await p.locator('.web-market-card').count(),0);
  await p.getByText(/você prefere 4 ou 5 bocas/).waitFor();
  const beforeSuggestion=posts.length;
  await p.getByRole('button',{name:'4 bocas',exact:true}).click();
  assert.match(await p.locator('#message').inputValue(),/fogão de 4 bocas hoje/);
  assert.equal(posts.length,beforeSuggestion);
  priced=true;staleQuote=false;
  await p.locator('#message').fill('Como está a bolsa de valores hj');await p.locator('#askAI').click();
  await p.getByRole('region',{name:'Dados do Ibovespa'}).waitFor();
  await p.getByText('Quer entender o que mexeu com o Ibovespa nesse pregão?',{exact:true}).waitFor();
  await p.locator('#message').fill('Rascunho que deve ficar intacto.');
  await p.getByRole('button',{name:'Por que caiu?',exact:true}).click();
  assert.equal(await p.locator('#message').inputValue(),'Rascunho que deve ficar intacto.');
  await p.locator('#message').fill('');
  const beforeMarketSuggestion=posts.length;
  await p.getByRole('button',{name:'Por que caiu?',exact:true}).click();
  assert.equal(posts.length,beforeMarketSuggestion);
  assert.equal(await p.locator('#message').inputValue(),'E por que caiu?');
  await p.locator('#webPlanned').waitFor();await p.locator('#askAI').click();
  await p.getByText('Consulta: E por que caiu?',{exact:true}).waitFor();
  assert.match(posts.at(-1).query,/Ibovespa da B3.*11 de dezembro de 2026/);
  await p.getByText(context,{exact:true}).waitFor();
  assert.equal(await p.locator('.web-market-card').count(),0);
  for(const phrase of ['E por que isso aconteceu?','O que puxou a queda?']){
   await p.locator('#message').fill('Como está a bolsa de valores hj');await p.locator('#askAI').click();
   await p.getByRole('region',{name:'Dados do Ibovespa'}).waitFor();
   await p.locator('#message').fill(phrase);await p.locator('#webPlanned').waitFor();
   await p.locator('#askAI').click();await p.getByText('Consulta: '+phrase,{exact:true}).waitFor();
   assert.match(posts.at(-1).query,/Ibovespa da B3.*11 de dezembro de 2026/);
  }
  await p.locator('#newTop').click();await p.locator('#message').fill('E por que caiu?');
  assert.equal(await p.locator('#webPlanned').isVisible(),false);
  await p.locator('#message').fill('Busca um lugar onde comer na minha região');
  const beforeDining=posts.length, beforeOrdinary=ordinary.length;
  await p.locator('#askAI').click();
  await p.getByText(/Qual cidade ou bairro você quer que eu pesquise/).waitFor();
  assert.equal(posts.length,beforeDining);assert.equal(ordinary.length,beforeOrdinary);
  await p.locator('#message').fill('Em Embu das Artes');
  await p.locator('#webPlanned').waitFor();await p.locator('#askAI').click();
  await p.getByText('Consulta: Em Embu das Artes',{exact:true}).waitFor();
  assert.match(posts.at(-1).query,/Onde comer em Embu das Artes/);
  assert.equal(ordinary.length,beforeOrdinary);
  assert.equal(meshReads,0);
  await p.locator('#newTop').click();
  for(const [phrase,city] of [['Embu das Artes','Embu das Artes, SP'],['São Paulo, SP','São Paulo, SP'],['Tô em Embu das Artes','Embu das Artes, SP'],['Itu','Itu, SP']]){
   await p.locator('#message').fill('Onde posso comer na região?');await p.locator('#askAI').click();
   await p.getByText(/Qual cidade ou bairro você quer que eu pesquise/).waitFor();
   for(const notCity of ['Tanto faz','Rua das Flores, 40','Embu das Artes, RJ']){
    await p.locator('#message').fill(notCity);assert.equal(await p.locator('#webPlanned').isVisible(),false);
   }
   await p.locator('#message').fill('Bom Jesus');
   const priorPosts=posts.length;
   await p.locator('#askAI').click();
   await p.locator('#chatStatus').getByText(/Qual é o estado/).waitFor();assert.equal(posts.length,priorPosts);
   await p.locator('#message').fill(phrase);await p.locator('#webPlanned').waitFor();
   await p.locator('#askAI').click();await p.getByText('Consulta: '+phrase,{exact:true}).waitFor();
   assert.ok(posts.at(-1).query.includes('Onde comer em '+city+'?'));
   await p.locator('#newTop').click();
   await p.locator('#message').fill(phrase);assert.equal(await p.locator('#webPlanned').isVisible(),false);
   await p.locator('#message').fill('');
  }
  const intro=p.getByRole('region',{name:'Localização opcional'});
  await intro.waitFor();await p.context().grantPermissions(['geolocation'],{origin:'https://nexus.test'});
  await p.context().setGeolocation({latitude:-23.5505,longitude:-46.6333,accuracy:30});
  await intro.getByRole('button',{name:'Ativar localização'}).click();
  await p.locator('#chatStatus').getByText('Localização ativada para buscas na região.',{exact:true}).waitFor();
  await p.waitForFunction(()=>document.querySelector('#chatStatus').textContent==='',{},{timeout:5000});
  assert.equal(meshReads,0);
  await p.locator('#message').fill('Tô com fome');await p.locator('#askAI').click();await p.waitForFunction(()=>!document.querySelector('#message').disabled);
  await p.locator('#message').fill('Quero pedir na região o que tem de referência');
  await p.locator('#askAI').click();
  await p.getByText('Região usada: São Paulo, SP (cidade aproximada)',{exact:true}).waitFor();
  assert.match(posts.at(-1).query,/Onde comer em São Paulo, SP/);
  assert.deepEqual(Object.keys(posts.at(-1)),['query']);
  assert.doesNotMatch(posts.at(-1).query,/23.5505|46.6333/);
  assert.equal(meshReads,1);
  await p.getByText('Bistrô de teste',{exact:true}).waitFor();
  assert.match(await p.getByRole('link',{name:'Abrir no mapa'}).getAttribute('href'),/^https:\/\/www.google.com\/maps\/search/);
  assert.equal(await p.getByText('Pizzaria sem evidência').count(),0);
  await p.locator('#message').fill('Onde cortar o cabelo lugares próximos');await p.locator('#askAI').click();
  await p.getByText('Consulta: Onde cortar o cabelo lugares próximos',{exact:true}).waitFor();
  assert.match(posts.at(-1).query,/Onde encontrar barbearias e salões de cabelo em São Paulo, SP/);
  await p.getByRole('heading',{name:'Lugares na região'}).waitFor();
  assert.equal(await p.locator('.place-thumb img').count(),0);
  await p.route(placeVisual,r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64')}));
  await p.getByRole('button',{name:'Mostrar imagens dos locais'}).click();
  await p.locator('.place-thumb img').waitFor();
  assert.equal(await p.locator('.place-thumb img').getAttribute('referrerpolicy'),'no-referrer');
  assert.doesNotMatch(posts.at(-1).query,/23.5505|46.6333/);
  await p.context().setGeolocation({latitude:40.71,longitude:-74,accuracy:30});
  const beforeOutside=posts.length;
  await p.locator('#message').fill('Onde comer por perto?');await p.locator('#askAI').click();
  await p.getByText(/Qual cidade ou bairro você quer que eu pesquise/).waitFor();assert.equal(posts.length,beforeOutside);
  await p.locator('#newTop').click();
  const startTv=posts.length, chatBeforeTv=ordinary.length;
  await p.locator('#message').fill('Quero comprar uma tv onde está mais barato hj');
  await p.locator('#askAI').click();
  await p.getByText(/Qual tamanho de TV você procura/).waitFor();
  assert.equal(posts.length,startTv);assert.equal(ordinary.length,chatBeforeTv);
  await p.getByRole('button',{name:'50″',exact:true}).click();
  assert.equal(posts.length,startTv);
  assert.equal(await p.locator('#message').inputValue(),'50 polegadas');
  await p.locator('#askAI').click();await p.getByText('Consulta: 50 polegadas',{exact:true}).waitFor();
  assert.match(posts.at(-1).query,/Onde comprar TV de 50 polegadas.*frete ou estoque/);
  await p.getByRole('heading',{name:'Preços encontrados'}).waitFor();
  assert.deepEqual(await p.locator('.offer-store').allTextContents(),['Casas Bahia','Magalu']);
  assert.equal(await p.getByText('Menor preço encontrado',{exact:true}).count(),1);
  assert.match(await p.locator('.offer-list').textContent(),/1.999,00/);
  assert.equal(await p.locator('.offer-list a').count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(ordinary.length,chatBeforeTv);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
 console.log('OK: flag, sessão, origem, privacidade, cota, sem retry, fontes HTTPS, consentimento, auto e bypass no Android simulado.');
})().catch(e=>{console.error(e);process.exitCode=1});
