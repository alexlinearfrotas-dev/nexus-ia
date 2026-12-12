import { reserveConsent, reserveEligible, tryReserve } from './reserve.mjs';
import { isMarketQuery, marketRecord, quoteSchema, spClock } from './market.mjs';
import { offerCategory, offerSchema, offerCards } from './offers.mjs';
const origin='https://alexlinearfrotas-dev.github.io';
const provider='https://api.exa.ai/search';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const protectedQuery=/(?:@|https?:|www\.|\n|\b(?:cpf|cnpj|rg|pix|senha|token|api key|contrato|orçamento|proposta|telefone|whatsapp|cliente|meu|minha|nosso|nossa)\b|(?:\D|^)(?:\d[\s().+-]*){8,}(?:\D|$))/iu;
const clip=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
const summary=s=>clip(clip(s,2400).replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/gi,'$1').replace(/(?:https?:\/\/|www\.)[^\s<>()]+/gi,''),1800);
function validSource(raw){
 try{
  const u=new URL(raw?.url);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname.length<5||!u.hostname.includes('.')||/^(\d|localhost\b)|\.(local|localhost|internal|test|invalid|onion)$/i.test(u.hostname)||u.href.length>2048)return null;
  u.hash='';const title=clip(raw?.title,160),snippet=clip(raw?.content,380);return title?{url:u.href,title,snippet,highlights:Array.isArray(raw?.highlights)?raw.highlights.slice(0,12).map(h=>clip(h,1800)):[],image:raw?.image,favicon:raw?.favicon}:null;
 }catch{return null}
}
const diningSlots=['One','Two','Three'];
const diningSchema={type:'object',description:'Escolha até três estabelecimentos reais na região solicitada, com os nomes oficiais e os endereços completos da unidade (rua, número se publicado e município, além do bairro se disponível). Cite a página do local ou uma ficha confiável que mostre nome e endereço. Não repita o mesmo lugar, não invente telefone, horário, distância ou endereço. Omita itens sem fonte.',properties:Object.fromEntries(diningSlots.flatMap(k=>[['name'+k,{type:'string',description:'Nome publicado da unidade.'}],['address'+k,{type:'string',description:'Endereço da mesma unidade, com município.'}]]))};
const hostForm=h=>h.toLowerCase().replace(/^www\./,'');
const brandForm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function placeVisual(name,row){
 try{
  const root=new URL(row.url),host=hostForm(root.hostname),brand=brandForm(host.split('.')[0]);
  if(brand.length<5||!brandForm(name).includes(brand)||!brandForm(row.title).includes(brand))return null;
  for(const [raw,kind] of [[row.image,'photo'],[row.favicon,'icon']]){
   if(typeof raw!=='string'||raw.length>650)continue;
   try{
    const u=new URL(raw);
    if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||u.hash||hostForm(u.hostname)!==host)continue;
    if(!/\.(?:jpe?g|png|webp|avif|ico)$/iu.test(u.pathname)||/(?:pixel|track|spacer|blank)/iu.test(u.pathname))continue;
    return {url:u.href,kind};
   }catch{}
  }
 }catch{}
 return null;
}
function diningCards(output,sourceRows){
 const rec=output?.content,ground=output?.grounding;
 if(!rec||typeof rec!=='object'||!Array.isArray(ground))return [];
 const sources=new Map(sourceRows.map(row=>[row.url,row]));
 const evidence=field=>new Set(ground.filter(g=>g?.field===field&&g.confidence==='high'&&Array.isArray(g.citations)).flatMap(g=>g.citations.map(c=>{try{const u=new URL(c.url);u.hash='';return u.href}catch{return ''}}).filter(u=>sources.has(u))));
 const results=[],seen=new Set();
 for(const k of diningSlots){
  const rawName=rec['name'+k],rawAddress=rec['address'+k];
  if(typeof rawName!=='string'||typeof rawAddress!=='string'||rawName.length>110||rawAddress.length>210||/[<>@]|https?:|www\./iu.test(rawName+' '+rawAddress))continue;
  const name=rawName.trim(),address=rawAddress.trim(),key=name.toLocaleLowerCase('pt-BR')+'|'+address.toLocaleLowerCase('pt-BR');
  if(name.length<3||address.length<10||seen.has(key))continue;
  const a=evidence('address'+k);
  const joint=[...evidence('name'+k)].filter(u=>a.has(u));
  if(!joint.length)continue;
  const visual=joint.map(u=>placeVisual(name,sources.get(u))).find(Boolean);
  results.push({name,address,...(visual?{visual}:{})});seen.add(key);
 }
 return results;
}
async function smallBody(req){
 const reader=req.body?.getReader();if(!reader)return null;
 const parts=[];let count=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   count+=value.length;if(count>2600){await reader.cancel();return null}
   parts.push(value);
  }
  return JSON.parse(await new Blob(parts).text());
 }catch{return null}
}
export function searchHandler({base,anon,service,key,enabled=false,reserveKey='',reserveEnabled=false,now=()=>new Date(),fetcher=fetch}){
 return async req=>{
  const c={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,apikey,content-type','access-control-allow-methods':'GET,POST,OPTIONS','vary':'Origin','cache-control':'no-store','x-content-type-options':'nosniff'};
  const out=(data,status=200)=>Response.json(data,{status,headers:c});
  if(req.headers.has('origin')&&req.headers.get('origin')!==origin)return out({error:'Origem não autorizada.'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:c});
  if(!['GET','POST'].includes(req.method))return out({error:'Método inválido.'},405);
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer \S+$/.test(auth))return out({error:'Entre na sua conta.'},401);
  if(!base||!anon||!service||!enabled||!key)return req.method==='GET'?out({enabled:false}):out({error:'Pesquisa na web ainda não está disponível.'},503);
  try{
   const reserveActive=reserveEnabled===true&&typeof reserveKey==='string'&&!!reserveKey.trim();
   const f=(url,opts={})=>fetcher(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(13000),...opts});
   const id=await f(base+'/auth/v1/user',{headers:{apikey:anon,authorization:auth}});
   if(!id.ok)return out({error:'Sessão inválida.'},401);
   const user=await id.json();
   if(!uuid.test(user?.id)||!user.email_confirmed_at||user.is_anonymous)return out({error:'Confirme sua conta.'},403);
   if(req.method==='GET')return out(reserveActive?{enabled:true,reserve:'Tavily'}:{enabled:true});
   const body=await smallBody(req);const query=typeof body?.query==='string'?body.query.trim():'';
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>k!=='query'&&k!=='reserve')||('reserve'in body&&body.reserve!==reserveConsent)||query.length<5||query.length>280||protectedQuery.test(query))return out({error:'Use só uma pergunta curta e pública, sem dados pessoais ou do projeto.'},400);
   const quota=await f(base+'/rest/v1/rpc/nexus_reserve_search',{method:'POST',headers:{authorization:'Bearer '+service,apikey:service,'content-type':'application/json'},body:JSON.stringify({p_user:user.id})});
   if(!quota.ok)return out({error:'Não foi possível conferir o limite de pesquisa.'},503);
   if(await quota.json()!==true){
    // Read only this account's counter, after the original atomic gate refused the request.
    // If the counter cannot be checked, explain the pilot limit without promising a reset time.
    const day=spClock(now()).day;
    const filter=new URLSearchParams({select:'calls',user_id:'eq.'+user.id,usage_day:'eq.'+day,limit:'1'});
    try{
     const lookup=await f(base+'/rest/v1/nexus_search_daily?'+filter,{headers:{authorization:'Bearer '+service,apikey:service},signal:AbortSignal.timeout(1500)});
     if(lookup.ok){
      const rows=await lookup.json();
      if(Array.isArray(rows)&&Number.isInteger(rows[0]?.calls)&&rows[0].calls>=5)return out({code:'NEXUS_SEARCH_DAILY_LIMIT',error:'Você usou as 5 buscas de hoje. A cota diária renova à meia-noite (horário de Brasília).'},429);
     }
    }catch{}
    return out({code:'NEXUS_SEARCH_PILOT_LIMIT',error:'A busca atingiu o limite do piloto da NEXUS. Tente mais tarde.'},429);
   }
   const isDining=/^onde (?:comer|encontrar (?:barbearias e salões de cabelo|farmácias|supermercados|oficinas mecânicas|pet shops)) em\s+\p{L}/iu.test(query),isMarket=!isDining&&isMarketQuery(query), shopping=!isDining&&!isMarket?offerCategory(query):'', started=now();
   const payload={query,type:'auto',numResults:5,userLocation:'BR',contents:{highlights:true},outputSchema:{type:'text',description:'Responda em português do Brasil, em até 900 caracteres. Comece pela resposta concreta, sem repetir a pergunta nem escrever ‘com base na pesquisa’. Use frases naturais e até três itens curtos se ajudarem a comparar. Use só os dados das páginas. Em informação atual, diga a data do dado. Em compras, dê modelo exato, loja e preço por opção; compare a mesma variante e diga qual foi a mais barata entre as encontradas. Não invente preço, frete ou estoque. Se faltar informação relevante, diga exatamente o que não confirmou, sem sugerir que a pessoa procure sozinha.'}};
   if(isMarket)payload.outputSchema=quoteSchema(spClock(started).day);
   else if(isDining)payload.outputSchema=diningSchema;
   else if(shopping)payload.outputSchema=offerSchema(shopping);
   const canUseReserve=reserveActive&&body.reserve===reserveConsent&&!isMarket&&!isDining&&!shopping&&reserveEligible(query);
   let answer;
   try{answer=await f(provider,{method:'POST',headers:{'x-api-key':key,'content-type':'application/json'},body:JSON.stringify(payload)});}catch(e){if(!canUseReserve)throw e;}
   const transient=!answer||answer.status===402||answer.status===429||[500,502,503,504].includes(answer.status);
   if(canUseReserve&&transient&&!req.signal.aborted){
    const backup=await tryReserve(f,{key:reserveKey,query,now,validSource,requestSignal:req.signal});
    if(backup)return out(backup);
    return out({code:'NEXUS_SEARCH_RESERVE_UNAVAILABLE',error:'Exa e Tavily não retornaram um resultado utilizável. Tente mais tarde.'},502);
   }
   if(!answer)return out({error:'A consulta não pôde ser concluída.'},502);
   if(answer.status===402||answer.status===429)return out({code:'NEXUS_SEARCH_PROVIDER_LIMIT',error:'A busca gratuita do Exa atingiu o limite ou está indisponível agora.'},429);
   if(!answer.ok)return out({error:'O buscador não conseguiu responder agora.'},502);
   const data=await answer.json(),seen=new Set(),sources=[];
   for(const val of Array.isArray(data.results)?data.results.slice(0,10):[]){
    const v=validSource(val);if(v&&!seen.has(v.url)){sources.push(v);seen.add(v.url);}
    if(sources.length===5)break;
   }
   if(!sources.length)return out({error:'Não encontrei fontes para confirmar a resposta. Tente outra pergunta.'},404);
   const checkedAt=now();
   const market=isMarket?marketRecord(data.output,checkedAt,sources.map(s=>s.url)):null;
   const offers=shopping?offerCards(data.output,sources,query,shopping):null;
   const shopText=offers?.length?offers.map(o=>o.model+(o.variant?' ('+o.variant+')':'')+' · '+o.store+' · '+new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(o.price)).join(' | ')+'. Frete e estoque não confirmados.':'Não consegui confirmar um preço anunciado para o modelo exato nesta busca.';
   return out({answer:isMarket||isDining?'':shopping?shopText:summary(data.output?.content),...(shopping?{offers}:{}),...(isDining?{places:diningCards(data.output,sources)}:{}),sourceCount:sources.length,checkedAt:checkedAt.toISOString(),provider:'Exa',...(isMarket?{market}:{})});
  }catch{return out({error:'A consulta não pôde ser concluída. Nenhuma nova tentativa foi feita automaticamente.'},502)}
 };
}
