import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const script=readFileSync("site/google-favorites.js","utf8");
function fixture(gpc=false){
 const make=()=>({hidden:true,disabled:false,textContent:"",listeners:{},addEventListener(n,f){this.listeners[n]=f;}});
 const host=make(),fallback=make(),consent=make(),toggle=make(),status=make(),tags=[];
 fallback.hidden=false;let reloads=0;
 const selectors={"[google-favorites-btn]":host,"[data-google-favorites-fallback]":fallback,"[data-google-favorites-consent]":consent,"[data-google-favorites-enable]":toggle,"[data-google-favorites-status]":status};
 vm.runInNewContext(script,{document:{querySelector:()=>({querySelector:s=>selectors[s]}),createElement:()=>make(),head:{appendChild:s=>tags.push(s)}},navigator:{globalPrivacyControl:gpc},location:{reload:()=>reloads++},setTimeout:()=>{}});
 return {host,fallback,consent,toggle,status,tags,reloads:()=>reloads};
}
test("native dark Google button is never requested before explicit opt-in",()=>{
 const f=fixture();assert.equal(f.tags.length,0);assert.equal(f.fallback.hidden,false);assert.equal(f.host.hidden,true);assert.equal(f.consent.hidden,false);
 f.toggle.listeners.click();assert.equal(f.tags.length,1);assert.equal(f.tags[0].src,"https://news.google.com/swg/js/v1/publisher.js");
 f.host.shadowRoot={querySelector:()=>({})};f.tags[0].listeners.load();
 assert.equal(f.host.hidden,false);assert.equal(f.fallback.hidden,true);
 f.toggle.listeners.click();assert.equal(f.reloads(),1);
});
test("Google block or error leaves a usable direct link",()=>{
 const f=fixture();f.toggle.listeners.click();f.tags[0].listeners.error();
 assert.equal(f.host.hidden,true);assert.equal(f.fallback.hidden,false);
});
test("global privacy control never offers or loads the optional SDK",()=>{
 const f=fixture(true);assert.equal(f.consent.hidden,true);assert.equal(f.tags.length,0);assert.equal(f.toggle.listeners.click,undefined);
});
