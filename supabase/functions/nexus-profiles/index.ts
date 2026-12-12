const origin='https://alexlinearfrotas-dev.github.io';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function profileHandler({base,anon,service,fetcher=fetch}){
 return async req=>{
  const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  const out=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});
  if(req.headers.has('origin')&&req.headers.get('origin')!==origin)return out({error:'Origem não autorizada.'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(!['GET','POST'].includes(req.method))return out({error:'Método inválido.'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [^ ]+$/.test(auth))return out({error:'Entre na sua conta.'},401);
  if(!base||!anon||!service)return out({error:'Perfis indisponíveis.'},503);
  const call=(path,opt={})=>fetcher(base+path,{...opt,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const srv={apikey:service,Authorization:'Bearer '+service};
  try{
   const response=await call('/auth/v1/user',{headers:{apikey:anon,Authorization:auth}});
   if(!response.ok)return out({error:'Sessão inválida.'},401);
   const user=await response.json();
   if(!uuid.test(user?.id)||!user.email_confirmed_at||user.is_anonymous)return out({error:'Confirme sua conta.'},403);
   const admin=user.app_metadata?.nexus_admin===true;
   if(req.method==='GET'){
    if(admin)return out({role:'admin'});
    const result=await call('/rest/v1/nexus_account_roles?select=role&limit=1&user_id=eq.'+user.id,{headers:srv});
    if(!result.ok)return out({error:'Não foi possível consultar o perfil.'},503);
    const rows=await result.json();return out({role:rows[0]?.role==='team'?'team':'client'});
   }
   if(!admin)return out({error:'Só um administrador pode atribuir perfis.'},403);
   const reader=req.body?.getReader();if(!reader)return out({error:'Pedido vazio.'},400);
   const chunks=[];let size=0;
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel().catch(()=>{});return out({error:'Pedido longo demais.'},413)}chunks.push(value);}
   let data;try{data=JSON.parse(await new Blob(chunks).text())}catch{return out({error:'Pedido inválido.'},400)}
   const email=typeof data?.email==='string'?data.email.trim().toLowerCase():'';
   if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||!['client','team'].includes(data?.role))return out({error:'Informe um e-mail válido e escolha Cliente ou Equipe.'},400);
   const result=await call('/rest/v1/rpc/nexus_assign_account_role',{method:'POST',headers:{...srv,'Content-Type':'application/json'},body:JSON.stringify({p_email:email,p_role:data.role})});
   if(!result.ok)return out({error:'Não foi possível confirmar a alteração.'},503);
   if(await result.json()!==true)return out({error:'Não há uma conta confirmada elegível com esse e-mail.'},404);
   return out({updated:true,role:data.role});
  }catch{return out({error:'Não foi possível confirmar a operação.'},502);}
 };
}
if(typeof Deno!=='undefined')Deno.serve(profileHandler({base:Deno.env.get('SUPABASE_URL'),anon:Deno.env.get('SUPABASE_ANON_KEY'),service:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}));
