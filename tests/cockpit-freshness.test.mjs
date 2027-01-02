import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeVisibilityObservation as norm,VISIBILITY_SOURCES} from '../backend/src/website-visibility.mjs';
const app=fs.readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
const guarded=app.slice(app.indexOf('function cockpitIdleForRead()'),app.indexOf('function registerServiceWorker()'));
const now=Date.parse('2027-01-02T16:00:00Z');
function setup({hidden=false,auth=true,busy=false,editing=false,voiceFocus=false,voicePressed=false,speaking=false,paused=false,playing=false,view='overview',last=now-300000,direct=false,mode='production'}={}){
 const x={calls:[],timers:[],state:{authUser:auth?{}:null,syncInFlight:busy,activeView:view,lastSyncAt:last},RUNTIME:{mode},Date:{now:()=>now},document:{hidden,activeElement:{matches:()=>editing,closest:()=>voiceFocus},querySelector:k=>k.includes('aria-pressed')?voicePressed:k.includes('direct-sva')?direct:null,querySelectorAll:()=>playing?[{paused:false,ended:false}]:[]},window:{speechSynthesis:{speaking,paused}},probeApiHealth(){},setInterval(fn,ms){x.timers.push({fn,ms})},syncProductionData(v){x.calls.push(v)}};
 vm.runInNewContext(guarded+'\nstartHealthLoop();',x);x.timers.find(t=>t.ms===60000).fn();return x.calls;
}
test('visible logged-in cockpit refreshes only when stale',()=>{assert.equal(setup().length,1);assert.equal(setup({last:now-299999}).length,0);assert.equal(setup({view:'accounting'}).length,1);});
test('idle fallback does not poll hidden, logged-out, demo, busy, editing, voice or direct-distribution forms',()=>{for(const opts of [{hidden:true},{auth:false},{busy:true},{editing:true},{voiceFocus:true},{voicePressed:true},{speaking:true},{paused:true},{playing:true},{view:'accounting',direct:true},{view:'settings'},{view:'wholesale'},{mode:'demo'}])assert.equal(setup(opts).length,0,JSON.stringify(opts));});
const at='2027-01-02T14:00:00Z',row=(source,data)=>({entity_id:source,details:{schema_version:'pgi-cockpit-visibility/1',domain:'audiotel-premium-pro.com',source,source_id:VISIBILITY_SOURCES[source],observed_at:at,data}});
const bot={from:'2027-01-01T23:00:00Z',to:at,bots:[{name:'googlebot',requests:1}],unclassified_requests:1};
const ga={today_date:'2027-01-02',today:{active:1,views:2,events:3,key_events:0},week_from:'2026-12-26',week_to:'2027-01-01',week:{active:2,views:3},realtime_30min:0};
test('robot and analytics freshness reflect their different update schedules',()=>{assert.equal(norm(row('robots',bot),new Date('2027-01-02T15:15:00Z')).stale,false);assert.equal(norm(row('robots',bot),new Date('2027-01-02T15:15:01Z')).stale,true);assert.equal(norm(row('ga4',ga),new Date('2027-01-02T16:00:00Z')).stale,false);assert.equal(norm(row('ga4',ga),new Date('2027-01-02T16:00:01Z')).stale,true);});
test('billing period cutoff distinct from time checked; no future cutoff accepted',()=>{const v={cycle_from:'2027-01-01',cycle_to:'2027-02-01',included_credit_usd:20,usage_usd:1,billed_usage_usd:0,costs:{memory:1,build:0,cpu:0,observability:0,other:0},data_through:'2027-01-02T08:00:00Z'};assert.equal(norm(row('vercel',v),new Date(at)).data.data_through,v.data_through);assert.equal(norm(row('vercel',{...v,data_through:'2027-01-03T08:00:00Z'}),new Date(at)).data.data_through,undefined);});