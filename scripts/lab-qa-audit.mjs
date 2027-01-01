import {createRequire} from "node:module";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PGI_QA_PLAYWRIGHT_PATH||"playwright");
const axe=process.env.PGI_QA_AXE_PATH||require.resolve("axe-core/axe.min.js");
const port=18772,base="http://127.0.0.1:"+port;
const child=spawn(process.execPath,["scripts/lab-qa-server.mjs"],{env:{PATH:process.env.PATH,PGI_QA_LOCAL:"1",PORT:String(port)},stdio:"inherit"});
let browser;
try{
 let ready=false;
 for(let i=0;i<50;i++){try{const r=await fetch(base+"/api/v1/health");if(r.ok){assert.equal((await r.json()).production_data,false);ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 assert.equal(ready,true,"Laboratoire indisponible");
 browser=await chromium.launch({executablePath:process.env.PGI_QA_CHROMIUM||undefined,headless:true,args:["--no-sandbox"]});
 const report=[];
 for(const viewport of [{width:360,height:800},{width:1440,height:900}]){
  const context=await browser.newContext({viewport,serviceWorkers:"block"});
  await context.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
  for(const path of ["/","/portabilite-numero-sva/","/demande-ouverture/?type=portabilite"]){
   const page=await context.newPage();
   await page.goto(base+path,{waitUntil:"domcontentloaded"});
   await page.addScriptTag({path:axe});
   const result=await page.evaluate(async()=>await window.axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}));
   const width=await page.evaluate(()=>({body:document.documentElement.scrollWidth,view:innerWidth}));
   report.push({page:path,width:viewport.width,horizontalOverflow:width.body>width.view,passes:result.passes.length,violations:result.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>n.target.join(" ")).slice(0,8),count:v.nodes.length}))});
   await page.close();
  }
  await context.close();
 }
 // Verify test endpoints cannot touch real services and diagnostic is purely local.
 const d=await fetch(base+"/api/v1/public/vercel-sva-diagnostic",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({minutes:10000,reversement:2000,fees:0,goal:"reversement",consent:true})});
 assert.equal((await d.json()).source,"calcul_local");
 const lead=await fetch(base+"/api/v1/public/hubspot/lead",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({processing_consent:true,service_intent:"portability"})});
 assert.equal((await lead.json()).simulation,true);
 const deny=await fetch(base+"/api/v1/billing/stripe/webhook",{method:"POST"});assert.equal(deny.status,403);
 console.log(JSON.stringify({safety:"isolated, external requests denied, mock only",report},null,2));
}finally{await browser?.close();child.kill();}
