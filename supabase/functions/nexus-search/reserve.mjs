export const reserveConsent='tavily-v1';
const tavilyEndpoint='https://api.tavily.com/search';
// The reserve pilot does not provide structured market, commercial, or local evidence.
const unsupported=/(?:\b(?:onde|pr[oó]xim[oa]s?|perto|endere[çc]o|cep|restaurantes?|lojas?|com[eé]rcio|d[oó]lar|euros?|cota[çc][ãa]o|bolsa|a[çc][õo]es|bitcoin|b3|pre[çc]os?|cust[oa]s?|comprar|compras?|promo[çc][ãa]o|not[aá]rio|pessoa|pessoal)\b|r\$)/iu;
export const reserveEligible=query=>typeof query==='string'&&!unsupported.test(query);
const clean=value=>String(value||'').replace(/<[^>]*>|(?:https?:\/\/|www\.)[^\s<>()]*/gi,'').replace(/[\r\n\t\s]+/g,' ').trim();
export async function tryReserve(f,{key,query,now,validSource,requestSignal}){
 if(requestSignal?.aborted)return null;
 try{
  const timeout=AbortSignal.timeout(6500);
  const signal=requestSignal?AbortSignal.any([requestSignal,timeout]):timeout;
  const r=await f(tavilyEndpoint,{
   method:'POST',signal,
   headers:{authorization:'Bearer '+key,'content-type':'application/json'},
   body:JSON.stringify({query,topic:'general',search_depth:'basic',max_results:3,auto_parameters:false,include_answer:false,include_raw_content:false,include_images:false,safe_search:true})
  });
  if(!r.ok)return null;
  const data=await r.json(),lines=[],used=new Set();
  for(const raw of Array.isArray(data?.results)?data.results.slice(0,3):[]){
   const source=validSource(raw);
   if(!source||used.has(source.url))continue;
   const text=clean(source.snippet).slice(0,210),title=clean(source.title).slice(0,75);
   if(!title||text.length<30)continue;
   used.add(source.url);
   lines.push('• '+title+' — '+text);
  }
  return lines.length?{answer:lines.join('\n\n'),sourceCount:lines.length,checkedAt:now().toISOString(),provider:'Tavily'}:null;
 }catch{return null}
}
