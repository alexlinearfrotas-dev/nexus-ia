const slots=['One','Two','Three'];
const stores=new Map(Object.entries({
 'magazineluiza.com.br':'Magalu','casasbahia.com.br':'Casas Bahia','pontofrio.com.br':'Ponto',
 'extra.com.br':'Extra','amazon.com.br':'Amazon','mercadolivre.com.br':'Mercado Livre',
 'carrefour.com.br':'Carrefour','fastshop.com.br':'Fast Shop','havan.com.br':'Havan',
 'samsung.com':'Samsung','lg.com':'LG','consul.com.br':'Consul','brastemp.com.br':'Brastemp',
 'electrolux.com.br':'Electrolux','philco.com.br':'Philco','lojascolombo.com.br':'Lojas Colombo',
 'lojasmel.com':'Lojas Mel','madeiramadeira.com.br':'MadeiraMadeira','webcontinental.com.br':'Webcontinental',
}));
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const key=s=>norm(s).replace(/[^a-z0-9]/g,'');
const present=(value,words)=>norm(words).split(/[^a-z0-9-]+/).some(w=>key(w)===key(value));
const shopHost=url=>{try{const h=new URL(url).hostname;return [...stores.keys()].find(d=>h===d||h.endsWith('.'+d))}catch{}};
export function offerCategory(query){
 const q=norm(query);
 if(!/\b(?:comprar|compra|barat[oa]s?|precos?|ofertas?|promocao|lojas?)\b/.test(q))return '';
 if(/\b(?:tv|televisao|televisor)\b/.test(q))return 'tv';
 if(/\bfogao\b/.test(q))return 'stove';
 return '';
}
export function offerSchema(category){
 return {type:'object',description:'Encontre até três anúncios atuais no Brasil, de lojas distintas, para um único modelo exato de '+(category==='tv'?'TV':'fogão')+' compatível com o pedido. Só páginas de produto das lojas (não listas, notícias ou comparadores). Use o código oficial do fabricante, não um SKU interno da loja. Compare mesma variante: tamanho, voltagem e demais características. Transcreva preço total anunciado em reais (não parcela, desconto, preço antigo, kit ou cupom). Cite a mesma página para código e preço. Omita campos que não puder comprovar.',properties:Object.fromEntries(slots.flatMap(k=>[['model'+k,{type:'string',description:'Código exato do fabricante correspondente à oferta.'}],['price'+k,{type:'number',description:'Preço total em BRL da oferta, sem frete, comprovado no texto da página.'}]]))};
}
function priceIn(price,excerpts){
 return excerpts.some(s=>{
  const plain=norm(s);
  if(/\b(?:indisponivel|esgotado|fora de estoque|produto usado|recondicionado|seminovo)\b/.test(plain))return false;
  return [...plain.matchAll(/r\$\s*(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})(?!\d)/g)].some(m=>{
   if(Number(m[1].replace(/\./g,''))*100+Number(m[2])!==Math.round(price*100))return false;
   const before=plain.slice(Math.max(0,m.index-35),m.index);
   const after=plain.slice(m.index+m[0].length,m.index+m[0].length+32);
   return !/(?:\d{1,2}\s*x\s*(?:de\s*)?|parcelas?\s*(?:de\s*)?|(?:de|era|economize|desconto de|no boleto de)\s*:?\s*)$/.test(before)
    &&!/^\s*(?:\/\s*mes|por mes|mensais|em cada parcela|de desconto)\b/.test(after);
  });
 });
}
export function offerCards(output,rows,query,category){
 let rec=output?.content;try{if(typeof rec==='string')rec=JSON.parse(rec)}catch{return []}
 if(!rec||typeof rec!=='object'||!Array.isArray(output?.grounding))return [];
 const evidence=field=>new Set(output.grounding.filter(g=>g?.field===field&&g.confidence==='high'&&Array.isArray(g.citations)).flatMap(g=>g.citations.map(c=>{try{const u=new URL(c.url);u.hash='';return u.href}catch{return ''}})));
 const groups=new Map();
 const requestedInches=category==='tv'?query.match(/\b(\d{2,3})\s*(?:polegadas\b|pol\b|["″])/iu)?.[1]:'';
 const requestedBurners=category==='stove'?query.match(/\b([4-6])\s*bocas?\b/iu)?.[1]:'';
 const specified=norm(query).match(/\b(?=[a-z0-9-]{4,24}\b)(?=[a-z0-9-]*[a-z])(?=[a-z0-9-]*\d{2})[a-z0-9-]+\b/g)||[];
 for(const k of slots){
  const model=typeof rec['model'+k]==='string'?rec['model'+k].trim():'', price=rec['price'+k];
  if(!/^[A-Z0-9][A-Z0-9 -]{3,34}$/i.test(model)||!/[a-z]/i.test(model)||!/[0-9]/.test(model)||!Number.isFinite(price)||price<100||price>100000||Math.abs(price*100-Math.round(price*100))>1e-6)continue;
  if(specified.length&&!specified.some(v=>key(v)===key(model)))continue;
  const modelSources=evidence('model'+k),priceSources=evidence('price'+k);
  for(const r of rows){
   const host=shopHost(r.url), excerpts=r.highlights??[];
   if(!host||!modelSources.has(r.url)||!priceSources.has(r.url)||!present(model,r.title)||!priceIn(price,excerpts))continue;
   const title=norm(r.title);
   if(!/\b(?:tv|televisao|televisor)\b/.test(title)&&category==='tv'||!/\bfogao\b/.test(title)&&category==='stove')continue;
   if(/\b(?:usad[oa]|recondicionad[oa]|seminov[oa]|kit|suporte|controle remoto)\b/.test(title))continue;
   if(requestedInches&&!new RegExp('(?:^|[^0-9])'+requestedInches+'\\s*(?:polegadas\\b|pol\\b|["″”])').test(title)&&!new RegExp('^[a-z]{0,5}'+requestedInches+'[a-z]').test(key(model)))continue;
   if(requestedBurners&&!new RegExp('\\b'+requestedBurners+'\\s*bocas?\\b').test(title))continue;
   const voltages=[...new Set(title.match(/\b(?:110|127|220)\s*v\b/g)?.map(v=>v.replace(/\s/g,'').replace('110','127'))||[])];
   if(voltages.length>1)continue;
   const variant=/\bbivolt\b/.test(title)?'Bivolt':voltages[0]?.toUpperCase()||'';
   const groupKey=key(model)+'|'+variant+(category==='stove'&&!variant?'|'+host:'');
   const g=groups.get(groupKey)||new Map(),old=g.get(host);
   if(!old||old.price>price)g.set(host,{model,store:stores.get(host),price,...(variant?{variant}:{})});
   groups.set(groupKey,g);
  }
 }
 const ordered=[...groups.values()].map(g=>[...g.values()].sort((a,b)=>a.price-b.price));
 ordered.sort((a,b)=>b.length-a.length||a[0].price-b[0].price);
 return ordered[0]||[];
}
