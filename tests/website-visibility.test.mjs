import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeVisibilityObservation as normalize,readWebsiteVisibility,VISIBILITY_SOURCES} from '../backend/src/website-visibility.mjs';
const at='2027-01-02T03:06:00Z',now=new Date(at),row=(id,data,extra={})=>({entity_id:id,details:{schema_version:'pgi-cockpit-visibility/1',source:id,source_id:VISIBILITY_SOURCES[id],observed_at:at,domain:'audiotel-premium-pro.com',data,...extra}});
const ga={today_date:'2027-01-02',today:{active:13,views:31,events:140,key_events:0,private:'excluded'},week_from:'2026-12-26',week_to:'2027-01-01',week:{active:20,views:121},realtime_30min:0};
const gsc={from:'2026-12-04',to:'2026-12-31',clicks:12,impressions:600,ctr:2,position:10.1,index_date:'2026-12-28',indexed:35,not_indexed:17};
const bot={from:'2027-01-01T23:00:00Z',to:at,bots:[{name:'yandexbot',requests:21},{name:'gptbot',requests:4},{name:'bingbot',requests:15}],unclassified_requests:1000};
const vercel={cycle_from:'2027-01-01',cycle_to:'2027-02-01',included_credit_usd:20,usage_usd:4,billed_usage_usd:0,costs:{memory:2,build:1,cpu:.3,observability:.2,other:.5}};
test('all four verified sources retain only bounded aggregate fields',()=>{for(const [id,v] of Object.entries({ga4:ga,gsc,robots:bot,vercel})){const r=normalize(row(id,v),now);assert.equal(r.source,id);assert.equal(r.stale,false);assert.doesNotMatch(JSON.stringify(r),/private|excluded/);}assert.equal(normalize(row('robots',bot),now).data.verified_requests,40);assert.equal(normalize(row('ga4',ga),now).data.today.key_events,0);});
test('source isolation, malformed values, invalid timestamp or duplicate bots cannot yield fabricated totals',()=>{assert.equal(normalize(row('ga4',ga,{source_id:'570131880'}),now),null);assert.equal(normalize(row('ga4',ga,{domain:'pgi-estate.com'}),now),null);assert.equal(normalize(row('ga4',{...ga,today:{...ga.today,active:null}}),now),null);assert.equal(normalize(row('gsc',{...gsc,ctr:Infinity}),now),null);assert.equal(normalize(row('robots',{...bot,bots:[{name:'x',requests:2},{name:'X',requests:3}]}),now),null);assert.equal(normalize(row('robots',{...bot,bots:[{name:'<script>',requests:1}]}),now),null);assert.equal(normalize(row('vercel',{...vercel,usage_usd:10}),now),null);assert.equal(normalize(row('gsc',gsc,{observed_at:'2027-02-01T00:00:00Z'}),now),null);});
test('older verified records remain labelled stale; missing source remains absent',async()=>{const later=new Date('2027-01-03T08:00:00Z');assert.equal(normalize(row('ga4',ga),later).stale,true);let qs=[];const store={readSql:{begin:async(mode,f)=>{assert.equal(mode,'read only');return f({unsafe:async q=>{qs.push(q);return q.startsWith('SELECT')?[row('ga4',ga),row('robots',bot)]:[];}});}}};const r=await readWebsiteVisibility(store,now);assert.deepEqual(Object.keys(r).sort(),['ga4','robots']);assert.ok(qs[1].includes("entity_type='website_visibility'"));assert.deepEqual(await readWebsiteVisibility({},now),{});});

test('GSC search phrases use verified query totals, sorted by clicks then impressions, without private fields',()=>{
 const q=[{query:'numéro audiotel',clicks:0,impressions:4,visitor:'not exposed'},{query:'audiotel premium',clicks:1,impressions:6},{query:'audiotel',clicks:0,impressions:160}];
 const d=normalize(row('gsc',{...gsc,query_total:3,queries:q}),now).data;
 assert.deepEqual(d.queries.map(v=>v.query),['audiotel premium','audiotel','numéro audiotel']);assert.equal(d.query_total,3);assert.doesNotMatch(JSON.stringify(d),/visitor/);
 for(const bad of [{query_total:1,queries:q},{query_total:2,queries:[q[0],q[0]]},{query_total:1,queries:[{query:'mail@example.com',clicks:0,impressions:1}]},{query_total:1,queries:[{query:'0612345678',clicks:0,impressions:1}]},{query_total:1,queries:[{query:'test',clicks:2,impressions:1}]}]){
 const a=normalize(row('gsc',{...gsc,...bad}),now).data;assert.equal(a.queries,undefined);assert.equal(a.clicks,gsc.clicks);
 }
 assert.deepEqual(normalize(row('gsc',{...gsc,query_total:0,queries:[]}),now).data.queries,[]);
});
