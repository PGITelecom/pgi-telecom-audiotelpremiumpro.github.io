import fs from "node:fs/promises";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {JSDOM}=require(process.env.PGI_QA_JSDOM_PATH||"jsdom");
const axe=await fs.readFile(process.env.PGI_QA_AXE_PATH||require.resolve("axe-core/axe.min.js"),"utf8");
const out=[];
for(const [page,file] of [["Accueil","dist/index.html"],["Portabilité","dist/portabilite-numero-sva/index.html"],["Demande","dist/demande-ouverture/index.html"]]){
 const dom=new JSDOM(await fs.readFile(file,"utf8"),{runScripts:"outside-only",url:"https://lab.invalid/"});
 const w=dom.window;w.eval(axe);
 const rules=["document-title","html-has-lang","html-lang-valid","label","button-name","link-name","image-alt","aria-valid-attr","aria-valid-attr-value","aria-required-attr","aria-allowed-attr","aria-roles","landmark-one-main","region","heading-order"];
 const result=await w.axe.run({runOnly:{type:"rule",values:rules}});
 out.push({page,passes:result.passes.map(v=>v.id),violations:result.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,nodes:v.nodes.map(n=>n.target.join(" ")).slice(0,8)})),manual:result.incomplete.map(v=>v.id)});
 w.close();
}
console.log(JSON.stringify({scope:"DOM only: no CSS rendering, contrast, keyboard or mobile claim",out},null,2));
