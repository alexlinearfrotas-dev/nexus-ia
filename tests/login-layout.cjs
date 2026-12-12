const {chromium,devices}=require('playwright'), assert=require('node:assert/strict'), fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/preview-chromium',args:['--no-sandbox']});
 try{
  for(const [width,height] of [[320,570],[360,700],[430,850],[1280,850]]){
   const p=await browser.newPage({...devices['Pixel 7'],viewport:{width,height},deviceScaleFactor:1});
   const error=[];
   p.on('pageerror',e=>error.push(e.message));
   await p.route('**/*',r=>{const u=new URL(r.request().url());return u.hostname==='nexus.test'&&u.pathname==='/conta.html'?r.fulfill({contentType:'text/html',body:fs.readFileSync('conta.html','utf8')}):r.abort()});
   await p.goto('http://nexus.test/conta.html');
   const box=async id=>await p.locator(id).boundingBox();
   const [email,pass,enter,signup,recover,install]=await Promise.all(['#email','#pass','.auth-submit','#signup','#recover','#installAuth'].map(box));
   for(const b of [pass,enter,install]){assert.ok(Math.abs(email.x-b.x)<1);assert.ok(Math.abs(email.width-b.width)<1);assert.ok(b.height>=44);}
   assert.ok(Math.abs(signup.y-recover.y)<1);assert.ok(signup.x+signup.width<=recover.x);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   await p.locator('#recover').click(); await p.locator('#recoveryScreen').waitFor();
   await p.locator('#recoveryClose').click(); await p.locator('#installAuth').click();
   await p.locator('#installScreen').waitFor();assert.deepEqual(error,[]);await p.close();
  }
  console.log('OK: alinhamento e controles de entrada em larguras 320, 360, 430 e 1280 px.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
