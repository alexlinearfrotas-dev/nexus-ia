const ibovespa=/\bibovespa\b|\bbolsa(?: de valores)?(?: brasileira)?\s+(?:hoje|hj|agora|agr)\b/iu;
export const isMarketQuery=q=>ibovespa.test(q)&&!/\b(?:nasdaq|dow jones|s&p|americana|nova york|europeia|japonesa)\b/iu.test(q);
const fields={
 quoteDate:'Data do pregão desta cotação, em YYYY-MM-DD, não a data da publicação.',
 points:'Total do Ibovespa dessa cotação, em número decimal JSON sem separador de milhar.',
 state:'Use somente close para fechamento desse pregão ou intraday para cotação durante o pregão. Menção ao fechamento anterior não transforma uma cotação intradiária em fechamento.',
 marketTime:'Somente se intraday: hora observada da cotação em São Paulo, HH:MM. Não use a hora de publicação.',
 contextDate:'Data YYYY-MM-DD do pregão discutido pela reportagem usada para explicar o movimento. Cite a mesma reportagem de sessionContext, não apenas a fonte da cotação. Omita se não for explícita.',
 sessionContext:'Até duas frases curtas em português brasileiro sobre os fatores que fontes de mercado relacionaram ao movimento do Ibovespa nesse pregão. Sem números, datas, links, conselhos de investimento ou fatos de outro pregão. Pode usar uma reportagem diferente da fonte da cotação, desde que fale explicitamente do mesmo pregão; cite essa reportagem também em contextDate. Não invente explicação para preencher.',
 dayChangePercent:'Somente variação percentual do dia da mesma cotação com sinal, em número decimal JSON. Nunca use variação semanal, mensal, anual ou de outro horário.',
};
export function quoteSchema(clock){
 const {day,time}=spClock(clock), today=Date.parse(day), prior=priorTradingDay(today), session=sessionHours(day);
 let expected;
 if(!tradesOn(today))expected='Sem pregão nesta data; procure somente o fechamento de '+prior+'.';
 else if(!session||time<session.open)expected='Ainda não há negociação regular verificada no horário da consulta; procure somente o fechamento de '+prior+'.';
 else if(time<session.close)expected='Não há fechamento confirmado de hoje antes de '+session.close+'. Procure cotação de hoje observada entre '+session.open+' e '+(time<session.lastPrint?time:session.lastPrint)+' ou, sem ela, o fechamento de '+prior+'.';
 else expected='Procure o fechamento confirmado de hoje. Se indisponível, só use uma cotação intradiária observada entre '+session.open+' e '+session.lastPrint+' e identificada como tal, ou o fechamento de '+prior+'.';
 const description='Cotação do Ibovespa da B3. Data atual em São Paulo: '+day+'. '+expected+' Use o pregão mais recente com dados checáveis. Em fim de semana ou sem pregão, informe apenas o último fechamento com data explícita. Não deduza valores nem a sessão; deixe ausentes os campos sem fonte. Cite a mesma página que sustenta a data, o valor e a sessão dessa cotação.';
 return {type:'object',description,properties:Object.fromEntries(Object.entries(fields).map(([field,description])=>[field,{type:['points','dayChangePercent'].includes(field)?'number':'string',description}]))};
}
const dayMs=86400000;
// B3 listed equities, official holiday calendar (OC 054/2025-VNC and 057/2026-VNC).
// https://www.b3.com.br/pt_br/solucoes/plataformas/puma-trading-system/para-participantes-e-traders/calendario-de-negociacao/feriados/
// Update with B3 holidays for later years; weekends are always excluded.
const closures=new Set([
 '2026-01-01','2026-02-16','2026-02-17','2026-04-03','2026-04-21','2026-05-01',
 '2026-06-04','2026-09-07','2026-10-12','2026-11-02','2026-11-20','2026-12-24','2026-12-25','2026-12-31',
 '2027-01-01','2027-02-08','2027-02-09','2027-03-26','2027-04-21','2027-05-27',
 '2027-09-07','2027-10-12','2027-11-02','2027-11-15','2027-12-24','2027-12-31',
]);
// B3 cash equities: Nov 2025 announcement, OC 005/2026-PRE and OC 055/2026-VNC (replaces 050/2026-VNC).
// Ash Wednesday cash-equity schedule: OC 003/2026-VNC and OC 057/2026-VNC.
const regularHours=[
 {from:'2026-11-03',open:'10:00',lastPrint:'17:55',close:'18:00'},
 {from:'2026-03-09',open:'10:00',lastPrint:'16:55',close:'17:00'},
 {from:'2025-11-03',open:'10:00',lastPrint:'17:55',close:'18:00'},
];
const specialHours=new Map([
 ['2026-02-18',{open:'13:00',lastPrint:'17:55',close:'18:00'}],
 ['2027-02-10',{open:'13:00',lastPrint:'17:55',close:'18:00'}],
]);
const sessionHours=day=>specialHours.get(day)||regularHours.find(rule=>day>=rule.from);
const isoDay=ms=>new Date(ms).toISOString().slice(0,10);
function tradesOn(ms){
 return Number.isFinite(ms)&&![0,6].includes(new Date(ms).getUTCDay())&&!closures.has(isoDay(ms));
}
function priorTradingDay(today){
 if(!Number.isFinite(today))return '';
 let prior=today-dayMs;
 while(!tradesOn(prior))prior-=dayMs;
 return isoDay(prior);
}
export function spClock(clock){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(clock).map(({type,value})=>[type,value]));
 return {day:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
}
export function marketRecord(output, clock, sourceUrls){
 const rec=output?.content;
 if(!rec||typeof rec!=='object'||Array.isArray(rec)||!Array.isArray(output.grounding)||!Number.isFinite(clock.getTime()))return null;
 const {quoteDate,points,state,marketTime,dayChangePercent}=rec;
 if(typeof quoteDate!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(quoteDate)||!Number.isFinite(points)||points<10000||points>2000000||!['close','intraday'].includes(state))return null;
 const {day,time}=spClock(clock), quote=Date.parse(quoteDate), today=Date.parse(day);
 if(!Number.isFinite(quote)||new Date(quote).toISOString().slice(0,10)!==quoteDate||quote>today||!tradesOn(quote))return null;
 if(quote!==today){
  if(state!=='close'||quoteDate!==priorTradingDay(today))return null;
 }else{
  const session=sessionHours(day);
  if(!session)return null;
  if(state==='close'&&time<session.close)return null;
  if(state==='intraday'&&(typeof marketTime!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(marketTime)||marketTime<session.open||marketTime>session.lastPrint||marketTime>time))return null;
 }
 const norm=value=>{try{const u=new URL(value);u.hash='';return u.href;}catch{return ''}};
 const known=new Set(sourceUrls.map(norm));
 const supports=field=>new Set(output.grounding.filter(g=>g?.field===field&&g.confidence==='high'&&Array.isArray(g.citations)).flatMap(g=>g.citations.map(c=>norm(c?.url)).filter(url=>known.has(url))));
 const required=['quoteDate','points','state',...(state==='intraday'?['marketTime']:[])].map(supports);
 const common=[...required[0]].filter(url=>required.every(set=>set.has(url)));
 if(!common.length)return null;
 const changeEvidence=supports('dayChangePercent');
 const variation=Number.isFinite(dayChangePercent)&&Math.abs(dayChangePercent)<=100&&common.some(url=>changeEvidence.has(url))?dayChangePercent:null;
 const rawContext=typeof rec.sessionContext==='string'?rec.sessionContext.trim().replace(/\s+/gu,' '):'';
 const contextEvidence=supports('sessionContext'),dateEvidence=supports('contextDate');
 const explainsSameSession=common.some(url=>contextEvidence.has(url))||(rec.contextDate===quoteDate&&[...contextEvidence].some(url=>dateEvidence.has(url)));
 const context=rawContext.length>=25&&rawContext.length<=360&&!/[\p{N}<>@]|(?:https?:|www\.|\.com(?:\b|\.)|\.com\.br)/iu.test(rawContext)&&explainsSameSession?rawContext:null;
 return {quoteDate,points,state,marketTime:state==='intraday'?marketTime:null,variation,...(context?{context}:{})};
}
