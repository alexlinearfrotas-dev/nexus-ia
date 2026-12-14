const assert = require('node:assert/strict');
(async () => {
 const {marketRecord,quoteSchema}=await import('../supabase/functions/nexus-search/market.mjs');
 const {searchHandler}=await import('../supabase/functions/nexus-search/handler.mjs');
 const official='https://www.b3.com.br/cotacao';
 const fixture=(quoteDate,state,marketTime)=>({
  content:{quoteDate,state,points:143250.4,...(marketTime?{marketTime}:{})},
  grounding:['quoteDate','state','points','marketTime'].map(field=>({field,confidence:'high',citations:[{url:official}]}))
 });
 const tests=[
  ['pre-open has no intraday','2026-12-14T12:00Z','2026-12-14','intraday','08:55',false],
  ['prior Friday before Monday open','2026-12-14T12:00Z','2026-12-11','close','',true],
  ['same-day noon cannot be final','2026-12-14T15:00Z','2026-12-14','close','',false],
  ['opening print','2026-12-14T13:00Z','2026-12-14','intraday','10:00',true],
  ['future print','2026-12-14T13:00Z','2026-12-14','intraday','10:01',false],
  ['last normal print','2026-12-14T20:55Z','2026-12-14','intraday','17:55',true],
  ['closing auction is not a normal print','2026-12-14T20:59Z','2026-12-14','intraday','17:59',false],
  ['closing auction is not final yet','2026-12-14T20:59Z','2026-12-14','close','',false],
  ['closing auction scheduled to end','2026-12-14T21:00Z','2026-12-14','close','',true],
  ['after-market timestamp is not intraday','2026-12-14T22:00Z','2026-12-14','intraday','18:30',false],
  ['regular afternoon delayed print is still timestamped','2026-12-14T22:00Z','2026-12-14','intraday','17:40',true],
  ['Christmas Eve prior close','2026-12-24T22:00Z','2026-12-23','close','',true],
  ['Christmas Eve invalid print','2026-12-24T18:00Z','2026-12-24','intraday','11:00',false],
  ['March 2026 earlier closing schedule','2026-03-09T20:00Z','2026-03-09','close','',true],
  ['November 2026 later closing schedule','2026-11-03T20:00Z','2026-11-03','close','',false],
  ['Ash Wednesday opens at 13:00','2027-02-10T16:00Z','2027-02-10','intraday','12:59',false],
  ['Ash Wednesday accepts 13:00 print','2027-02-10T16:00Z','2027-02-10','intraday','13:00',true],
  ['Ash Wednesday 2026 rejects before 13:00','2026-02-18T16:00Z','2026-02-18','intraday','12:59',false],
 ];
 for(const [label,clock,day,state,time,valid] of tests){
  assert.equal(Boolean(marketRecord(fixture(day,state,time),new Date(clock),[official])),valid,label);
 }
 assert.match(quoteSchema(new Date('2026-12-14T12:00Z')).description,/somente o fechamento de 2026-12-11/);
 assert.match(quoteSchema(new Date('2027-02-10T16:30Z')).description,/entre 13:00 e 13:30/);
 assert.match(quoteSchema(new Date('2026-12-14T20:59Z')).description,/Não há fechamento confirmado de hoje antes de 18:00/);
 assert.match(quoteSchema(new Date('2026-12-24T18:00Z')).description,/Sem pregão.*2026-12-23/);
 const times=[new Date('2026-12-14T20:59:58Z'),new Date('2026-12-14T21:00:03Z')];
 const request=new Request('https://test.example/search',{method:'POST',headers:{authorization:'Bearer fake','content-type':'application/json'},body:JSON.stringify({query:'Como está a bolsa de valores hj?'})});
 const result=await searchHandler({
  base:'https://supabase.example',anon:'test',service:'test',key:'test',enabled:true,now:()=>times.shift(),
  fetcher:async(url,options)=>{
   if(url.endsWith('/auth/v1/user'))return Response.json({id:'d4a22329-e5d6-4bb6-8b3a-2f35f5b37b9a',email_confirmed_at:'2026-12-11'});
   if(url.endsWith('/rpc/nexus_reserve_search'))return Response.json(true);
   assert.equal(url,'https://api.exa.ai/search');
   assert.match(JSON.parse(options.body).outputSchema.description,/Não há fechamento confirmado/);
   return Response.json({results:[{title:'B3',url:official}],output:fixture('2026-12-14','close')});
  }
 })(request);
 assert.equal(result.status,200);
 const body=await result.json();
 assert.equal(body.market,null);
 assert.equal(body.checkedAt,'2026-12-14T21:00:03.000Z');
 console.log('OK: '+tests.length+' market timing cases, four provider prompts, and a request crossing the closing auction. No live search.');
})().catch(e=>{console.error(e);process.exitCode=1});
