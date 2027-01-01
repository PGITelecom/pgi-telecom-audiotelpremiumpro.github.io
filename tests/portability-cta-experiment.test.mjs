import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const tracking=fs.readFileSync("site/hubspot-tracking.js","utf8");
const source=tracking.slice(tracking.indexOf("const PORT_AB_KEY="),tracking.indexOf("function track(name"));
const control="Déjà un numéro surtaxé ? Demander ma portabilité";
const variant="Optimisez vos reversements : étudiez votre portabilité";
function harness({choice="accepted",random=0,gpc=false,path="/",storage=new Map(),unavailable=false}={}){
 const events=[],listeners=new Map();let observer,clock=1000;
 const anchor={textContent:control,href:"/portabilite-numero-sva/",addEventListener:(e,fn)=>listeners.set(e,fn),removeEventListener:e=>listeners.delete(e)};
 const context={publicPage:true,read:()=>choice,navigator:{globalPrivacyControl:gpc},path,Date:{now:()=>clock},
   sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>{if(unavailable)throw Error();storage.set(k,v)},removeItem:k=>storage.delete(k)},
   document:{querySelector:()=>anchor},window:{crypto:{getRandomValues:a=>a[0]=random},IntersectionObserver:true},
   IntersectionObserver:class {constructor(cb){this.cb=cb;observer=this}observe(){}disconnect(){}},
   send:(name,params)=>events.push([name,Object.keys(params)])};
 vm.createContext(context);
 vm.runInContext(source+"\n globalThis.experiment={start:portAbStart,stop:portAbStop,confirm:portAbConfirm,event:portAbEvent};",context);
 return {api:context.experiment,anchor,events,storage,expose:()=>observer?.cb([{isIntersecting:true,intersectionRatio:0.75}]),click:()=>listeners.get("click")?.(),expire:()=>clock+=4*60*60*1000+1};
}
test("Random halves share the same destination; view and click counted once",()=>{
 for(const [random,arm,copy] of [[2,"a",control],[3,"b",variant]]){
  const h=harness({random});h.api.start();assert.equal(h.anchor.textContent,copy);assert.equal(h.anchor.href,"/portabilite-numero-sva/");
  assert.deepEqual(h.events,[]);h.expose();h.expose();h.click();h.click();
  assert.deepEqual(h.events,[["pgi_portab_v1_"+arm+"_view",[]],["pgi_portab_v1_"+arm+"_click",[]]]);
 }
});
test("Consent, GPC and unavailable storage preserve control with no events",()=>{
 for(const options of [{choice:"rejected"},{choice:null},{gpc:true},{unavailable:true}]){
  const h=harness({...options,random:1});h.api.start();h.expose();h.click();
  assert.equal(h.anchor.textContent,control);assert.deepEqual(h.events,[]);assert.equal(h.storage.size,0);
 }
});
test("Stable assignment and new dossier only; failed, duplicate and different intent ignored",()=>{
 const h=harness({random:1});h.api.start();h.expose();
 const reload=harness({random:0,storage:h.storage});reload.api.start();reload.expose();assert.equal(reload.anchor.textContent,variant);assert.deepEqual(reload.events,[]);
 const form=harness({path:"/demande-ouverture/",storage:h.storage});
 const intent={service_intent:"portability"};
 for(const [i,r] of [[intent,{accepted:false,dossier_created:true}],[intent,{accepted:true,dossier_created:false}],[{service_intent:"new_number"},{accepted:true,dossier_created:true}]])form.api.confirm(i,r);
 assert.deepEqual(form.events,[]);
 form.api.confirm(intent,{accepted:true,dossier_created:true,dossier_ref:"private"});form.api.confirm(intent,{accepted:true,dossier_created:true});
 assert.deepEqual(form.events,[["pgi_portab_v1_b_request",[]]]);
});
test("No exposure, expired assignment and withdrawal never count conversion",()=>{
 const h=harness({random:1});h.api.start();
 const form=harness({path:"/demande-ouverture/",storage:h.storage});
 form.api.confirm({service_intent:"portability"},{accepted:true,dossier_created:true});assert.deepEqual(form.events,[]);
 h.expose();form.expire();form.api.confirm({service_intent:"portability"},{accepted:true,dossier_created:true});assert.deepEqual(form.events,[]);
 h.api.stop();assert.equal(h.anchor.textContent,control);assert.equal(h.storage.size,0);
});
test("Existing consent controller and actual success response wire the experiment",()=>{
 assert.match(tracking,/flush\(\);try\{portAbStart\(\)\}/);
 assert.match(tracking,/function reject\(\)\{portAbStop\(\)/);
 assert.match(tracking,/if\(name==="generate_lead"\)try\{portAbConfirm\(withContext,params\)/);
 assert.match(fs.readFileSync("site/site.js","utf8"),/if\(r\.ok&&data\.accepted===true\)window\.PGIAnalytics\?\.track\("generate_lead",data\)/);
});
