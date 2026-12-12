import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const portal=readFileSync("assets/client-portal.js","utf8");
const live=readFileSync("assets/client-live-finance.js","utf8");
const html=readFileSync("client.html","utf8");
const mobile=readFileSync("assets/client-mobile.js","utf8");
test("Business Live is physically mounted before the dashboard and directly reachable",()=>{
 assert.match(live,/box\.insertAdjacentHTML\("beforebegin",'<section id="client-live-money"/);
 assert.match(html,/<a href="#client-live-money">Business Live<\/a>/);
 assert.match(mobile,/data-client-anchor="client-live-money" data-client-home/);
 assert.doesNotMatch(portal,/scrollToBusinessLive\(|isFirstPageNavigation\(/);
});
function fixture(hash=""){
 let finish,scrolls=[],listeners=new Map();
 const elements={"customer-auth":{hidden:false},"customer-app":{hidden:true},"client-finance":{hidden:false,scrollIntoView:()=>scrolls.push("finance")}};
 const location={hash,href:"https://example.test/client.html"+hash};
 const ctx={location,URL,window:{scrollTo:()=>scrolls.push("top"),addEventListener:(t,fn)=>listeners.set(t,fn),removeEventListener:t=>listeners.delete(t)},document:{documentElement:{classList:{add(){},remove(){}},scrollTop:0},body:{scrollTop:0}},$:id=>elements[id],loadPortal:()=>new Promise(resolve=>{finish=resolve}),toast:()=>{},history:{replaceState(){}}};
 const code=portal.slice(portal.indexOf("function scrollAppTop(){"),portal.indexOf("function hideAuthPanels(){"));
 vm.runInNewContext(code,ctx);ctx.showApp();
 return {scrolls,finish:async()=>{finish();await Promise.resolve();await Promise.resolve()},interact:()=>listeners.get("wheel")?.(),elements};
}
test("normal entry lands at top while explicit finance links remain functional",async()=>{
 const a=fixture();assert.deepEqual(a.scrolls,["top"]);await a.finish();assert.deepEqual(a.scrolls,["top","top"]);
 const b=fixture("#client-finance");await b.finish();assert.deepEqual(b.scrolls,["finance"]);
 const c=fixture("#client-finance");c.elements["client-finance"].hidden=true;await c.finish();assert.deepEqual(c.scrolls,["top"]);
});
test("initial navigation never overrides a user's interaction",async()=>{
 const a=fixture("#client-finance");a.interact();await a.finish();assert.deepEqual(a.scrolls,[]);
});
test("a delayed live snapshot cannot revive a cleared or restricted session",()=>{
 assert.match(live,/seq!==s\.seq\|\|s\.denied/);
 assert.match(live,/"pgi:portal-session-cleared",stop/);
 assert.match(live,/p\.includes\("finance\.read"\)/);
});
