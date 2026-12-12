const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('conta.html','utf8');
assert.ok(html.includes('<meta name="nexus-release" content="'+JSON.parse(fs.readFileSync('nexus-version.json','utf8')).version+'">'));
const upgraded=html.replace('name="nexus-release" content="4.30"','name="nexus-release" content="4.31"');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/preview-chromium',args:['--no-sandbox']});
try {
 const newPage=async({hold=false,stale=false,version='4.31'}={})=>{
  const p=await b.newPage({...devices['Pixel 7'],viewport:{width:360,height:710},serviceWorkers:'block'});
  let open;const waiter=new Promise(r=>open=r);const results=[];
  p.on('pageerror',e=>results.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname==='nexus.test'){
    if(u.pathname==='/nexus-version.json'){if(hold)await waiter;return route.fulfill({json:{version}})}
    if(u.pathname==='/conta.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:u.searchParams.get('v')==='4.31'&&!stale?upgraded:html});
    return route.fulfill({status:404,body:''});
   }
   if(!u.hostname.endsWith('.supabase.co'))return route.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
   const values={'/auth/v1/token':{access_token:'fixture',refresh_token:'fixture-refresh',expires_in:3600},'/auth/v1/user':{id:'fixture-id',email:'fixture@example.invalid',app_metadata:{},email_confirmed_at:'2026-12-12'},'/functions/v1/nexus-chat':{enabled:true}};
   return route.fulfill({status:200,headers,json:values[u.pathname]??[]});
  });
  return {p,open,results};
 };
 const url='https://nexus.test/conta.html';
 const clean=await newPage();
 await clean.p.goto(url);await clean.p.waitForURL(/v=4\.31/);
 assert.equal(await clean.p.locator('meta[name="nexus-release"]').getAttribute('content'),'4.31');assert.deepEqual(clean.results,[]);
 await clean.p.close();

 const typing=await newPage({hold:true});
 await typing.p.goto(url);await typing.p.locator('#email').fill('teste@example.invalid');await typing.p.locator('#pass').fill('rascunho-ficticio');
 typing.open();await typing.p.locator('#nexusReleaseBanner').waitFor();
 await typing.p.locator('#nexusReleaseApply').click();
 assert.match(await typing.p.locator('#nexusReleaseText').textContent(),/Guarde/);assert.equal(typing.p.url(),url);
 assert.equal(await typing.p.locator('#pass').inputValue(),'rascunho-ficticio');
 await typing.p.locator('#email').fill('');await typing.p.locator('#pass').fill('');await typing.p.locator('#nexusReleaseApply').click();await typing.p.waitForURL(/v=4\.31/);
 assert.deepEqual(typing.results,[]);await typing.p.close();

 const draft=await newPage({hold:true});
 await draft.p.goto(url);
 // Allow the first check to see the release only after this simulated user is signed in.
 await draft.p.locator('#email').fill('teste@example.invalid');await draft.p.locator('#pass').fill('rascunho-ficticio');await draft.p.locator('#authSubmit').click();
 await draft.p.locator('#message').waitFor();await draft.p.locator('#message').fill('Não apagar este rascunho.');
 draft.open();await draft.p.locator('#nexusReleaseBanner').waitFor();
 await draft.p.locator('#nexusReleaseApply').click();
 assert.equal(await draft.p.locator('#message').inputValue(),'Não apagar este rascunho.');assert.equal(draft.p.url(),url);
 await draft.p.locator('#message').fill('');
 let dialogs=0;draft.p.on('dialog',d=>{dialogs++;d.dismiss()});
 await draft.p.locator('#nexusReleaseApply').click();assert.equal(dialogs,1);assert.equal(draft.p.url(),url);
 assert.deepEqual(draft.results,[]);await draft.p.close();

 const notReady=await newPage({stale:true});await notReady.p.goto(url);await notReady.p.locator('#nexusReleaseBanner').waitFor();await notReady.p.waitForTimeout(150);assert.equal(notReady.p.url(),url);
 await notReady.p.locator('#nexusReleaseApply').click();await notReady.p.getByText(/atualização ainda está chegando/).waitFor();
 assert.deepEqual(notReady.results,[]);await notReady.p.close();
 console.log('OK: releitura automática quando segura, versão confirmada, senha e rascunho preservados, sem logout surpresa e CDN antiga protegida.');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
