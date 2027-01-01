import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const tracking=fs.readFileSync("site/hubspot-tracking.js","utf8");
const source=tracking.slice(tracking.indexOf("const SPEED_PUBLIC_PATHS="),tracking.indexOf("function loadGtm()"));
function harness({choice="accepted",gpc=false,path="/",host="audiotel-premium-pro.com",publicPage=true}={}){
 const nodes=[], c={publicPage,path,navigator:{globalPrivacyControl:gpc},read:()=>choice,URL,location:{hostname:host,origin:"https://"+host},window:{},document:{getElementById:id=>nodes.find(n=>n.id===id),createElement:()=>({}),head:{appendChild:n=>nodes.push(n)}}};
 vm.createContext(c);vm.runInContext(source+"\n globalThis.testSpeed={load:loadSpeedInsights,filter:speedBeforeSend};",c);
 return {nodes,api:c.testSpeed,consent:v=>choice=v};
}
test("Free script injected once only on consented public commercial pages",()=>{
 const h=harness();h.api.load();h.api.load();assert.equal(h.nodes.length,1);assert.equal(h.nodes[0].src,"/_vercel/speed-insights/script.js");
 for(const x of [{choice:null},{choice:"rejected"},{gpc:true},{path:"/client.html"},{path:"/cockpit/"},{host:"other.example"},{publicPage:false}]){
  const n=harness(x);n.api.load();assert.equal(n.nodes.length,0);
 }
});
test("Redaction strips parameters, refuses private URLs and stops after withdrawal",()=>{
 const h=harness({path:"/demande-ouverture/"});h.api.load();const a=h.api.filter({type:"vital",url:"https://audiotel-premium-pro.com/demande-ouverture/?ref=private#token"});
 assert.equal(a.url,"https://audiotel-premium-pro.com/demande-ouverture/");
 for(const url of ["https://audiotel-premium-pro.com/client.html","https://elsewhere.com/","not-a-public-path"])assert.equal(h.api.filter({type:"vital",url}),null);
 h.consent("rejected");assert.equal(h.api.filter({type:"vital",url:"https://audiotel-premium-pro.com/"}),null);
});
test("Consent text and provider are updated, legacy refusals respected",()=>{
 assert.match(tracking,/VERSION="2027-01-01-analytics-v2"/);
 assert.match(tracking,/x\?\.version==="2026-09-27-analytics-v1"&&x.choice==="rejected"/);
 assert.match(tracking,/try\{loadSpeedInsights\(\)\}catch/);
 assert.match(tracking,/Vercel Speed Insights mesure la rapidité/);
 assert.match(fs.readFileSync("site/seo/cookies-traceurs.html","utf8"),/Vercel Speed Insights/);
 assert.match(fs.readFileSync("site/seo/confidentialite.html","utf8"),/Vercel Speed Insights/);
});
