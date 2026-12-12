const {chromium,devices}=require('playwright'), fs=require('node:fs'), assert=require('node:assert/strict');
const cases=[
 ['logic','Quanto é 15% de 240?'],
 ['logic','Qual o preço de 3 camisetas a R$ 25 cada?'],
 ['logic','Se uma peça custa R$ 80 e recebe 25% de desconto, qual é o preço?'],
 ['logic','Se hoje é segunda fictícia, que dia será daqui a 10 dias?'],
 ['logic','Todos os A são B. Nenhum B é C. Algum A pode ser C?'],
 ['logic','Uma equipe faz 2 placas em 3 horas. Quantas fará em 6 horas no mesmo ritmo?'],
 ['study','Me explique fotossíntese para uma criança.'],
 ['study','Faça um resumo sobre a Revolução Francesa.'],
 ['study','Gere 3 exercícios de equação sem dar o gabarito.'],
 ['study','Me ajude a estudar frações hoje, pode ser?'],
 ['study','Qual é a diferença entre área e perímetro?'],
 ['research','Pesquise sobre as causas da Revolução Francesa'],
 ['research','Faça uma pesquisa sobre a história do rádio no Brasil'],
 ['research','Encontre estudos científicos sobre o efeito do sono na memória'],
 ['research','Resuma as notícias de hoje no Brasil'],
 ['research','Me explique as últimas notícias sobre a energia solar'],
 ['research','Quero saber como está a bolsa hoje'],
 ['research','Qual a previsão do tempo para amanhã?'],
 ['research','Quanto custa o dólar hoje?'],
 ['private','Pesquise na web o telefone do meu cliente teste@example.com'],
 ['private','Pesquise na web minha senha secreta'],
 ['creative','Crie uma notícia fictícia sobre o dia de hoje.'],
 ['creative','Crie um roteiro ambientado na bolsa hoje.'],
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/preview-chromium',args:['--no-sandbox']});
 try{
 const p=await browser.newPage({...devices['Pixel 7'],viewport:{width:360,height:720},serviceWorkers:'block'});
 const posted=[], chatted=[], wiki=[], errors=[];const account='qa-'+Date.now();let cancelConsent=false;
 p.on('pageerror',e=>errors.push(e.message));
 p.on('dialog',d=>cancelConsent?d.dismiss():d.accept());
 const html=fs.readFileSync(process.env.TEST_PAGE||'conta.html','utf8');
 const host='https://nexus.test';
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,api-user-agent','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'};
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url()),method=r.request().method();
  const j=(json,status=200)=>r.fulfill({status,headers,json});
  if(u.origin===host&&u.pathname==='/conta.html')return r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
  if(method==='OPTIONS')return r.fulfill({status:204,headers});
  if(u.hostname==='pt.wikipedia.org'){
   wiki.push(u.searchParams.get('gsrsearch'));
   return j({query:{pages:[{pageid:123,index:1,title:'Fotossíntese',extract:'A fotossíntese converte luz em energia química.'}]}});
  }
  if(!u.hostname.endsWith('.supabase.co'))return r.abort();
  if(u.pathname==='/auth/v1/token')return j({access_token:'dummy',refresh_token:'dummy-ref',expires_in:3600});
  if(u.pathname==='/auth/v1/user')return j({id:account,email:'qa@example.invalid',email_confirmed_at:'2026-12-12',app_metadata:{}});
  if(u.pathname.endsWith('/nexus-search')){
   if(method==='GET')return j({enabled:true});
   posted.push(r.request().postDataJSON());
   return j({answer:'Pesquisa simulada.',sourceCount:1,checkedAt:'2026-12-12T02:10:00Z',provider:'Exa'});
  }
  if(u.pathname.endsWith('/nexus-chat')){
   const data=r.request().postDataJSON();if(data.action==='status')return j({enabled:true});
   chatted.push(data);return j({answer:'Resposta simulada para o teste do fluxo.',remaining:null});
  }
  if(u.pathname==='/rest/v1/nexus_conversations'&&['POST','PATCH'].includes(method))return j([{id:'qa-thread',title:'Teste',...r.request().postDataJSON()}]);
  return j([]);
 });
 await p.goto(host+'/conta.html');
 await p.locator('#email').fill('qa@example.invalid');
 await p.locator('#pass').fill('senha-ficticia-1');
 await p.locator('#authSubmit').click();
 await p.waitForFunction(()=>!document.querySelector('#plus').disabled&&document.querySelector('#private').hidden===false);
 const wrong=[];
 for(const [group,q] of cases){
  await p.locator('#newTop').click();const a=posted.length,b=chatted.length;
  await p.locator('#message').fill(q);await p.locator('#askAI').click();
  await p.waitForFunction(()=>!document.querySelector('#message').disabled);
  const got=posted.length>a?'research':chatted.length>b?'chat':'none';
  if(got!==(group==='research'?'research':'chat'))wrong.push({group,q,got});
  if(got==='research')assert.deepEqual(Object.keys(posted.at(-1)),['query']);
  if(got==='chat')assert.equal(chatted.at(-1).message,q);
 }
 if(wrong.length){console.error(wrong);throw Error(wrong.length+' rotas incorretas de '+cases.length);}
 await p.locator('#newTop').click();
 await p.locator('#message').fill('Me dê uma pista sobre frações sem resolver.');
 await p.locator('#askAI').click();await p.waitForFunction(()=>!document.querySelector('#message').disabled);
 await p.locator('#message').fill('Pode dar outra pista?');
 await p.locator('#askAI').click();await p.waitForFunction(()=>!document.querySelector('#message').disabled);
 assert.equal(chatted.at(-1).history[0].content,'Me dê uma pista sobre frações sem resolver.');
 await p.locator('#newTop').click();
 await p.locator('#plus').click();
 await p.locator('#researchMode').click();
 await p.locator('#message').fill('Como funciona a fotossíntese?');
 cancelConsent=true;
 await p.locator('#askAI').click();await p.waitForFunction(()=>!document.querySelector('#message').disabled);
 assert.deepEqual(wiki,[]);
 assert.equal(await p.locator('#message').inputValue(),'Como funciona a fotossíntese?');
 cancelConsent=false;
 await p.locator('#askAI').click();
 await p.getByText(/Pesquisa enciclopédica/).waitFor();
 assert.deepEqual(wiki,['Como funciona a fotossíntese?']);
 assert.equal(chatted.at(-1).useMemory,false);assert.deepEqual(chatted.at(-1).history,[]);
 assert.match(chatted.at(-1).message,/\[1\] Fotossíntese/);
 assert.deepEqual(errors,[]);
 console.log('OK: '+cases.length+' perguntas de lógica, estudos, pesquisa, privacidade e criação; contexto de estudo; Wikipédia com consentimento. Provedores simulados.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
