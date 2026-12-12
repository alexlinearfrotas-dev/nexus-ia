const ORIGIN='https://alexlinearfrotas-dev.github.io';
const BUCKET='nexus-private-files';
const MAX=2097152;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES=new Map([
 ['pdf','application/pdf'],['jpg','image/jpeg'],['jpeg','image/jpeg'],['png','image/png'],['webp','image/webp'],['txt','text/plain'],
 ['docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
 ['xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
]);
function validFile(bytes,ext){
 const starts=(...p)=>p.every((v,i)=>bytes[i]===v);
 const tag=(i,n)=>String.fromCharCode(...bytes.slice(i,i+n));
 if(ext==='pdf')return tag(0,5)==='%PDF-';
 if(ext==='jpg'||ext==='jpeg')return starts(255,216,255);
 if(ext==='png')return starts(137,80,78,71,13,10,26,10);
 if(ext==='webp')return tag(0,4)==='RIFF'&&tag(8,4)==='WEBP';
 if(ext==='docx'||ext==='xlsx')return starts(80,75,3,4);
 if(ext==='txt'){try{return !new TextDecoder('utf-8',{fatal:true}).decode(bytes).includes(String.fromCharCode(0));}catch{return false;}}
 return false;
}
async function boundedBody(req){
 if(Number(req.headers.get('content-length'))>MAX)return null;
 const reader=req.body?.getReader();
 if(!reader)return new Uint8Array(0);
 let size=0;const parts=[];
 while(true){
  const {done,value}=await reader.read();
  if(done)break;
  size+=value.byteLength;
  if(size>MAX){await reader.cancel().catch(()=>{});return null;}
  parts.push(value);
 }
 const bytes=new Uint8Array(size);let offset=0;
 for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 return bytes;
}
export function makeHandler({base,anon,service,fetcher=fetch,now=()=>Date.now(),newId=()=>crypto.randomUUID()}){
 return async req=>{
  const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-nexus-filename','Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS','Vary':'Origin','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
  const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});
  const fail=(error,status)=>json({error},status);
  if(req.headers.has('origin')&&req.headers.get('origin')!==ORIGIN)return fail('Origem não permitida.',403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  const url=new URL(req.url),op=url.searchParams.get('action')||'list';
  if(![['list','GET'],['upload','POST'],['download','GET'],['delete','DELETE']].some(x=>x[0]===op&&x[1]===req.method))return fail('Operação inválida.',405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [^ ]+$/.test(auth))return fail('Entre na sua conta.',401);
  if(!base||!anon||!service)return fail('Central de arquivos indisponível.',503);
  const call=(path,options={})=>fetcher(base+path,{...options,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  const svc={apikey:service,Authorization:'Bearer '+service};
  const sj={...svc,'Content-Type':'application/json'};
  try{
   const ar=await call('/auth/v1/user',{headers:{apikey:anon,Authorization:auth}});
   if(!ar.ok)return fail('Sessão inválida.',401);
   const user=await ar.json();
   if(!UUID.test(user?.id)||!user.email_confirmed_at||user.is_anonymous)return fail('Confirme sua conta.',403);
   const owner=user.id;
   const access=await call('/rest/v1/nexus_pilot_unlimited?select=enabled&user_id=eq.'+owner+'&enabled=eq.true',{headers:svc});
   if(!access.ok)return fail('Não foi possível verificar seu acesso.',503);
   const enabled=await access.json();
   if(!Array.isArray(enabled)||enabled.length!==1||enabled[0]?.enabled!==true)return fail('Arquivos na nuvem disponíveis apenas para contas do piloto.',403);
   const table='/rest/v1/nexus_cloud_files?user_id=eq.'+owner;
   const fields='id,filename,mime_type,size_bytes,project_id,status,created_at';
   if(op==='list'){
    const r=await call(table+'&select='+fields+'&order=created_at.desc&limit=20',{headers:svc});
    if(!r.ok)return fail('Não foi possível listar os arquivos.',503);
    return json({files:await r.json(),limits:{bytes:10485760,files:20,perFile:MAX}});
   }
   if(op==='upload'){
    let name='';
    try{name=decodeURIComponent(req.headers.get('x-nexus-filename')||'').trim().normalize('NFC');}catch{}
    if(!name||name.length>180||/[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(name))return fail('Nome de arquivo inválido.',400);
    const ext=name.split('.').length>1?name.split('.').at(-1).toLowerCase():'';
    const mime=TYPES.get(ext);
    if(!mime)return fail('Use PDF, JPG, PNG, WEBP, TXT, DOCX ou XLSX.',415);
    const project=url.searchParams.get('project')||null;
    if(project){
     if(!UUID.test(project))return fail('Projeto inválido.',400);
     const pr=await call('/rest/v1/nexus_project_state?select=state&user_id=eq.'+owner+'&limit=1',{headers:svc});
     if(!pr.ok)return fail('Não foi possível conferir o projeto.',503);
     const rows=await pr.json();
     if(!Array.isArray(rows[0]?.state?.projects)||!rows[0].state.projects.some(x=>x?.id===project))return fail('Projeto não encontrado na sua conta.',404);
    }
    const bytes=await boundedBody(req);
    if(!bytes)return fail('Limite de 2 MB por arquivo.',413);
    if(!bytes.length||!validFile(bytes,ext))return fail('Arquivo vazio ou formato incompatível com o nome.',415);
    const id=newId(),where=table+'&id=eq.'+id,key=owner+'/'+id;
    const q=await call('/rest/v1/rpc/nexus_reserve_cloud_file',{method:'POST',headers:sj,body:JSON.stringify({p_id:id,p_user:owner,p_filename:name,p_mime:mime,p_size:bytes.byteLength,p_project:project})});
    if(!q.ok)return fail('Não foi possível reservar espaço.',503);
    if(await q.json()!==true)return fail('Limite de espaço ou quantidade do piloto atingido.',409);
    try{
     const put=await call('/storage/v1/object/'+BUCKET+'/'+key,{method:'POST',headers:{...svc,'Content-Type':mime,'x-upsert':'false','cache-control':'no-store'},body:bytes});
     if(put.ok){
      const done=await call(where+'&status=eq.reserved',{method:'PATCH',headers:{...sj,Prefer:'return=representation'},body:JSON.stringify({status:'ready'})});
      if(done.ok&&(await done.json()).length===1)return json({id},201);
     }
    }catch{}
    return fail('Não foi possível confirmar o envio. Consulte a lista antes de tentar outra vez.',502);
   }
   const id=url.searchParams.get('id')||'';
   if(!UUID.test(id))return fail('Arquivo inválido.',400);
   const where=table+'&id=eq.'+id;
   const r=await call(where+'&select='+fields+'&limit=1',{headers:svc});
   if(!r.ok)return fail('Não foi possível consultar o arquivo.',503);
   const [file]=await r.json();
   if(!file)return fail('Arquivo não encontrado.',404);
   const key=owner+'/'+id;
   if(op==='download'){
    if(file.status!=='ready')return fail('O arquivo ainda não está disponível.',409);
    const d=await call('/storage/v1/object/authenticated/'+BUCKET+'/'+key,{headers:svc});
    if(!d.ok||!d.body)return fail('Não foi possível baixar o arquivo.',d.status===404?404:502);
    return new Response(d.body,{headers:{...cors,'Content-Type':'application/octet-stream','Content-Disposition':'attachment'}});
   }
   if(file.status==='reserved'&&(!Number.isFinite(Date.parse(file.created_at))||Date.parse(file.created_at)+300000>now()))return fail('Envio em andamento ou pendente. Aguarde cinco minutos para remover.',409);
   if(file.status!=='deleting'){
    const mark=await call(where+'&status=eq.'+file.status,{method:'PATCH',headers:{...sj,Prefer:'return=representation'},body:'{"status":"deleting"}'});
    if(!mark.ok||(await mark.json()).length!==1)return fail('Arquivo alterado. Atualize a lista.',409);
   }
   const d=await call('/storage/v1/object/'+BUCKET,{method:'DELETE',headers:sj,body:JSON.stringify({prefixes:[key]})});
   if(!d.ok&&d.status!==404)return fail('Não foi possível confirmar a exclusão. Tente novamente pela lista.',502);
   const del=await call(where+'&status=eq.deleting',{method:'DELETE',headers:svc});
   if(!del.ok)return fail('Exclusão pendente. Atualize a lista e tente concluir.',502);
   return new Response(null,{status:204,headers:cors});
  }catch{return fail('Não foi possível confirmar a operação. Atualize a lista.',502);}
 };
}
if(typeof Deno!=='undefined')Deno.serve(makeHandler({base:Deno.env.get('SUPABASE_URL'),anon:Deno.env.get('SUPABASE_ANON_KEY'),service:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}));
