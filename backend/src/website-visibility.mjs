// Read-only, bounded presentation of independently collected business metrics.
// This is an observation journal, not a Google/Vercel API client.
const DOMAIN="audiotel-premium-pro.com";
export const VISIBILITY_SOURCES=Object.freeze({ga4:"556033345",gsc:"sc-domain:audiotel-premium-pro.com",gsc_ai:"sc-domain:audiotel-premium-pro.com",robots:"prj_Qjf77bDx4QwOcaV2yPKfUVv9TE0q",vercel:"team_GhbILdoZUN5puKJdrKp5nPQg"});
const schema="pgi-cockpit-visibility/1";
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e12;
const finite=(v,max=1e9)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=max;
const day=v=>typeof v==="string"&&/^20\d\d-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const stamp=v=>typeof v==="string"&&/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v)&&Number.isFinite(Date.parse(v));
const dates=(a,b)=>day(a)&&day(b)&&a<=b;
const counts=(d,ks)=>d&&ks.every(k=>count(d[k]));
const pick=(d,ks)=>Object.fromEntries(ks.map(k=>[k,d[k]]));
const costs=["memory","build","cpu","observability","other"];
export function normalizeVisibilityObservation(row,now=new Date()){
 const s=row?.entity_id,d=row?.details;
 if(!Object.hasOwn(VISIBILITY_SOURCES,s)||d?.schema_version!==schema||d.domain!==DOMAIN||d.source!==s||d.source_id!==VISIBILITY_SOURCES[s]||!stamp(d.observed_at)||Date.parse(d.observed_at)>now.getTime()+60000)return null;
 const v=d.data;let data=null;
 if(s==="ga4"&&day(v?.today_date)&&counts(v?.today,["active","views","events","key_events"])&&dates(v?.week_from,v?.week_to)&&counts(v?.week,["active","views"])&&count(v?.realtime_30min)){
  data={today_date:v.today_date,today:pick(v.today,["active","views","events","key_events"]),week_from:v.week_from,week_to:v.week_to,week:pick(v.week,["active","views"]),realtime_30min:v.realtime_30min};
 }else if(s==="gsc"&&dates(v?.from,v?.to)&&counts(v,["clicks","impressions"])&&finite(v.ctr,100)&&finite(v.position,10000)){
  data=pick(v,["from","to","clicks","impressions","ctr","position"]);
  // Google search phrases are aggregate dimensions, never visitor identifiers.
  if(Array.isArray(v.queries)&&v.queries.length<=100&&count(v.query_total)&&v.query_total>=v.queries.length){
   const seen=new Set(),queries=[];let valid=true;
   for(const q of v.queries){
    if(typeof q?.query!=="string"||!q.query.trim()||q.query.length>200||/[\x00-\x1f\x7f@]/.test(q.query)||/(?:\d[\s().-]*){7,}/.test(q.query)||seen.has(q.query)||!counts(q,["clicks","impressions"])||q.clicks>q.impressions){valid=false;break;}
    seen.add(q.query);queries.push(pick(q,["query","clicks","impressions"]));
   }
   if(valid){data.queries=queries.sort((a,b)=>b.clicks-a.clicks||b.impressions-a.impressions||a.query.localeCompare(b.query,"fr"));data.query_total=v.query_total;}
  }
  if(day(v.index_date)&&counts(v,["indexed","not_indexed"]))Object.assign(data,pick(v,["index_date","indexed","not_indexed"]));
 }else if(s==="gsc_ai"&&v?.report==="web_text_generative_ai"&&dates(v.from,v.to)&&Date.parse(v.to)<=Date.parse(d.observed_at)&&counts(v,["clicks","impressions"])&&v.clicks<=v.impressions&&finite(v.ctr,100)){
  data=pick(v,["report","from","to","clicks","impressions","ctr"]);
  // This report exposes no search phrases or positions; allow only observed aggregate dimensions.
  for(const [key,field,valid] of [
   ["countries","name",x=>typeof x==="string"&&x.length<=100&&/^[\p{L}\p{M}][\p{L}\p{M} .'’()-]*$/u.test(x)],
   ["pages","path",x=>typeof x==="string"&&x.length<=240&&/^\/[a-z0-9._~%/-]*$/i.test(x)&&!x.startsWith("//")],
   ["devices","name",x=>["Mobile","Ordinateur","Tablette"].includes(x)]
  ]){
   const rows=v[key];if(!Array.isArray(rows)||rows.length>100)continue;
   const seen=new Set();let c=0,i=0;
   if(rows.every(r=>{if(!valid(r?.[field])||seen.has(r[field])||!counts(r,["clicks","impressions"])||r.clicks>r.impressions)return false;seen.add(r[field]);c+=r.clicks;i+=r.impressions;return c<=v.clicks&&i<=v.impressions;}))data[key]=rows.map(r=>pick(r,[field,"clicks","impressions"])).sort((a,b)=>b.impressions-a.impressions||b.clicks-a.clicks||a[field].localeCompare(b[field],"fr"));
  }
 }else if(s==="robots"&&stamp(v?.from)&&stamp(v?.to)&&Date.parse(v.from)<Date.parse(v.to)&&Date.parse(v.to)<=Date.parse(d.observed_at)+60000&&Array.isArray(v.bots)&&v.bots.length<=100&&count(v.unclassified_requests)){
  const names=new Set();let valid=true;const bots=[];
  for(const b of v.bots){if(typeof b?.name!=="string"||!/^[a-z0-9._-]{1,60}$/i.test(b.name)||names.has(b.name.toLowerCase())||!count(b.requests)){valid=false;break;}names.add(b.name.toLowerCase());if(b.requests>0)bots.push({name:b.name.toLowerCase(),requests:b.requests});}
  if(valid){
   data={from:v.from,to:v.to,unclassified_requests:v.unclassified_requests,bots:bots.sort((a,b)=>b.requests-a.requests||a.name.localeCompare(b.name)),verified_requests:bots.reduce((a,b)=>a+b.requests,0)};
   // Only expose complete, reconciled, provider-observed time buckets, never inferred timestamps.
   if(v.bucket_minutes===5&&Array.isArray(v.passages)&&v.passages.length<=1500){
    const totals=new Map(bots.map(b=>[b.name,0])),keys=new Set(),passages=[];
    let complete=true;
    for(const p of v.passages){
     const t=Date.parse(p?.from),name=p?.name,key=name+'|'+t;
     if(!totals.has(name)||!stamp(p?.from)||t%300000!==0||t<Date.parse(v.from)||t+300000>Date.parse(v.to)||!count(p.requests)||p.requests===0||keys.has(key)){complete=false;break;}
     keys.add(key);totals.set(name,totals.get(name)+p.requests);passages.push(pick(p,['name','from','requests']));
    }
    if(complete&&bots.every(b=>totals.get(b.name)===b.requests)){
     data.bucket_minutes=5;data.passages=passages.sort((a,b)=>Date.parse(b.from)-Date.parse(a.from)||a.name.localeCompare(b.name));
    }
   }
  }
 }else if(s==="vercel"&&dates(v?.cycle_from,v?.cycle_to)&&finite(v?.included_credit_usd,1e6)&&finite(v?.usage_usd)&&finite(v?.billed_usage_usd)&&v?.costs&&costs.every(k=>finite(v.costs[k]))&&Math.abs(costs.reduce((a,k)=>a+v.costs[k],0)-v.usage_usd)<0.02){
  data={...pick(v,["cycle_from","cycle_to","included_credit_usd","usage_usd","billed_usage_usd"]),costs:pick(v.costs,costs)};
  if(stamp(v.data_through)&&Date.parse(v.data_through)<=Date.parse(d.observed_at))data.data_through=v.data_through;
 }
 if(!data)return null;
 return {source:s,observed_at:d.observed_at,stale:now.getTime()-Date.parse(d.observed_at)>(s==="robots"?75*60000:s==="ga4"?120*60000:26*3600000),data};
}
export async function readWebsiteVisibility(store,now=new Date()){
 if(typeof store?.readSql?.begin!=="function")return {};
 try{return await store.readSql.begin("read only",async tx=>{
  await tx.unsafe("SET LOCAL statement_timeout = '1500ms'");
  const rows=await tx.unsafe("SELECT DISTINCT ON (entity_id) entity_id,details FROM audit_log WHERE entity_type='website_visibility' AND action='platform.visibility.snapshot' AND entity_id IN ('ga4','gsc','gsc_ai','robots','vercel') ORDER BY entity_id,occurred_at DESC,id DESC");
  const out={};for(const row of rows){const o=normalizeVisibilityObservation(row,now);if(o)out[o.source]=o;}return out;
 });}catch{return {};}
}
