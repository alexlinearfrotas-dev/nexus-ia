const {chromium,devices}=require('playwright'),A=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/preview-chromium',args:['--no-sandbox']});
try{
const p=await browser.newPage({...devices['Pixel 7'],viewport:{width:360,height:720},serviceWorkers:'block'});
p.setDefaultTimeout(6500);
const host='https://nexus.test',html=fs.readFileSync('conta.html','utf8'),errors=[],prompts=[],calls=[],downloads=[],uploads=[],writes=[],web=[];
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,prefer,x-nexus-filename','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'};
const id='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
const fileId='20000000-0000-4000-8000-000000000001',otherFile='20000000-0000-4000-8000-000000000002',badFile='20000000-0000-4000-8000-000000000003';
const chatId='30000000-0000-4000-8000-000000000001';
const pdf=Buffer.from('%PDF-1.4\nConteúdo fictício de um manual de obra.\n%%EOF');
const recent={role:'user',content:'Marcador privado anterior no chat'};
const confidentialInstruction='Marcador de instrução privada do projeto';
let projectRow={revision:1,state:{projects:[{id,name:'Obra A',instructions:confidentialInstruction},{id:other,name:'Obra B',instructions:''}],links:{[chatId]:id}}};
const list=[
 {id:fileId,filename:'Manual de obra.pdf',size_bytes:pdf.length,status:'ready',project_id:id},
 {id:otherFile,filename:'PDF de outra obra.pdf',size_bytes:pdf.length,status:'ready',project_id:other},
 {id:badFile,filename:'PDF incorreto.pdf',size_bytes:pdf.length,status:'ready',project_id:id},
 {id:'20000000-0000-4000-8000-000000000004',filename:'Planilha.xlsx',size_bytes:pdf.length,status:'ready',project_id:id},
 {id:'20000000-0000-4000-8000-000000000005',filename:'PDF pendente.pdf',size_bytes:pdf.length,status:'reserved',project_id:id}
];
let confirmAnalyze=false;
p.on('dialog',async d=>{prompts.push(d.message());if(d.message().includes('ao Gemini')&&!confirmAnalyze)await d.dismiss();else await d.accept()});
p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',async r=>{
 const req=r.request(),u=new URL(req.url()),method=req.method(),j=(json,status=200)=>r.fulfill({status,headers,json});
 if(u.origin===host){
  if(u.pathname==='/conta.html')return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(u.pathname==='/nexus-version.json')return j({version:html.match(/name="nexus-release" content="([^"]+)/)[1]});
  return r.abort();
 }
 if(method==='OPTIONS')return r.fulfill({status:204,headers});
 if(u.hostname==='pt.wikipedia.org'){web.push('wiki');return j({});}
 if(!u.hostname.endsWith('.supabase.co'))return r.abort();
 if(u.pathname==='/auth/v1/token')return j({access_token:'fake-token',refresh_token:'fake-refresh',expires_in:3600});
 if(u.pathname==='/auth/v1/user')return j({id:'test-owner',email:'qa@example.invalid',email_confirmed_at:'2026-12-12',app_metadata:{}});
 if(u.pathname==='/rest/v1/nexus_project_state')return j([projectRow]);
 if(u.pathname==='/rest/v1/nexus_conversations'){
  if(method!=='GET'){writes.push(req.postDataJSON());return j([{id:chatId,title:'Conversa privada',...writes.at(-1)}]);}
  return j([{id:chatId,title:'Conversa privada',messages:[recent,{role:'assistant',content:'Resposta anterior.'}]}]);
 }
 if(u.pathname.endsWith('/nexus-search')){web.push('Exa');return j({enabled:true});}
 if(u.pathname.endsWith('/nexus-chat')){
  const data=req.postDataJSON();if(data.action==='status')return j({enabled:true});
  calls.push(data);return j({answer:'Resposta de teste baseada no PDF.',remaining:null});
 }
 if(u.pathname.endsWith('/nexus-files')){
  A.equal(req.headers().authorization,'Bearer fake-token');
  const action=u.searchParams.get('action');
  if(action==='list')return j({files:list});
  if(action==='upload'){
   uploads.push({project:u.searchParams.get('project'),file:req.postDataBuffer()});
   const name=decodeURIComponent(req.headers()['x-nexus-filename']);
   list.push({id:'20000000-0000-4000-8000-000000000010',filename:name,size_bytes:pdf.length,status:'ready',project_id:id});
   return j({uploaded:true});
  }
  if(action==='download'){
   const item=u.searchParams.get('id');downloads.push(item);
   return r.fulfill({status:200,headers,contentType:'application/octet-stream',body:item===badFile?Buffer.alloc(pdf.length,0x61):pdf});
  }
 }
 return j([]);
});
await p.goto(host+'/conta.html');
await p.locator('#email').fill('qa@example.invalid');await p.locator('#pass').fill('password-ficticio');
await p.locator('#authSubmit').click();
await p.locator('#private').waitFor({state:'visible'});
await p.locator('#menu').click();
await p.getByRole('button',{name:'Obra A',exact:true}).click();
await p.locator('#menu').click();
await p.getByRole('button',{name:'Conversa privada',exact:true}).click();
await p.getByText(recent.content,{exact:true}).waitFor();
await p.locator('#menu').click();
await p.locator('#projectFiles').click();
await p.locator('#filesCloudTab').click();
const library=p.locator('#cloudFilesList');
const selectFile=(name)=>library.locator('.library-card').filter({hasText:name});
await selectFile('Manual de obra.pdf').waitFor();
await p.locator('#cloudPick').setInputFiles({name:'Manual recém-enviado.pdf',mimeType:'application/pdf',buffer:pdf});
await selectFile('Manual recém-enviado.pdf').waitFor();
A.equal(uploads.length,1);
A.equal(uploads[0].project,id);
A.deepEqual(uploads[0].file,pdf);
A.equal(calls.length,0);
await p.locator('#cloudProject').selectOption('');
A.equal(await selectFile('PDF de outra obra.pdf').getByRole('button',{name:'Consultar PDF no chat'}).count(),0);
A.equal(await selectFile('PDF pendente.pdf').getByRole('button',{name:'Consultar PDF no chat'}).count(),0);
A.equal(await selectFile('Planilha.xlsx').getByRole('button',{name:'Consultar PDF no chat'}).count(),0);
await selectFile('PDF incorreto.pdf').getByRole('button',{name:'Consultar PDF no chat'}).click();
await p.locator('#cloudFeedback').getByText(/Não consegui confirmar o PDF/).waitFor();
await selectFile('Manual de obra.pdf').getByRole('button',{name:'Consultar PDF no chat'}).click();
await p.locator('#attachmentChip').waitFor({state:'visible'});
A.deepEqual(downloads,[badFile,fileId]);
A.equal(calls.length,0);
const question='Qual é a orientação do manual sobre segurança?';
await p.locator('#message').fill(question);
await p.locator('#askAI').click();
A.equal(calls.length,0);
A.equal(await p.locator('#message').inputValue(),question);
A.ok(prompts.at(-1).includes('Manual de obra.pdf')&&prompts.at(-1).includes('Gemini'));
confirmAnalyze=true;
await p.locator('#askAI').click();
await p.getByText('Resposta de teste baseada no PDF.',{exact:true}).waitFor();
await p.waitForFunction(()=>!document.querySelector('#message').disabled);
A.deepEqual(calls,[{action:'analyze',message:question,history:[],useMemory:false,attachment:{data:pdf.toString('base64'),mimeType:'application/pdf'}}]);
A.deepEqual(web,[]);
A.equal(writes.length,1);
A.deepEqual(writes[0].messages.at(-2),{role:'user',content:'[Anexo: Manual de obra.pdf]\n'+question});
A.ok(!JSON.stringify(writes[0]).includes(pdf.toString('base64')));
A.equal(await p.locator('#attachmentChip').isVisible(),false);
A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
A.deepEqual(errors,[]);
console.log('OK: Android simulado; upload por projeto, PDF existente, seleção explícita, cancelamento, isolamento, envio ao Gemini e salvamento sem bytes do PDF.');
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
