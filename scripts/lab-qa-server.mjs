import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import {analyzeSvaDiagnostic} from "../backend/src/vercel-sva-diagnostic.mjs";

const local=process.env.PGI_QA_LOCAL==="1"&&!process.env.VERCEL;
if(!local&&(process.env.PGI_QA_ONLY!=="1"||process.env.VERCEL_ENV==="production"||process.env.VERCEL_TARGET_ENV==="production")){
  throw new Error("Laboratory refuses to start outside isolated QA environment");
}
// No production backend, database, network client, Stripe, Resend, HubSpot, or real AI.
// The sole external UI exception is the official Vercel audit toolbar, only
// inside the already protected, non-production Vercel QA environment.
const toolbar=!local&&process.env.VERCEL==="1"&&process.env.PGI_QA_ONLY==="1";
const lockedCsp="default-src 'self';script-src 'self' 'unsafe-inline';style-src 'self' 'unsafe-inline';img-src 'self' data:;connect-src 'self';font-src 'self';object-src 'none';frame-src 'none';frame-ancestors 'none';form-action 'self';base-uri 'none'";
const toolbarCsp="default-src 'self';script-src 'self' 'unsafe-inline' https://vercel.live;style-src 'self' 'unsafe-inline' https://vercel.live;img-src 'self' data: blob: https://vercel.live https://vercel.com;connect-src 'self' https://vercel.live wss://ws-us3.pusher.com;font-src 'self' https://vercel.live https://assets.vercel.com;object-src 'none';frame-src https://vercel.live;frame-ancestors 'none';form-action 'self';base-uri 'none'";
const root=path.resolve("dist");
const allowedPages=new Set(["/","/solutions-audiotel/","/portabilite-numero-sva/","/demande-ouverture/","/numero-sva/","/comparateur-audiotel/","/changer-operateur-audiotel/","/tarif-numero-sva/","/reversement-audiotel/","/audiotel-professionnels/","/audiotel-independants/"]);
const types={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".json":"application/json",".ico":"image/x-icon"};
const banner='<div role="status" style="position:sticky;top:0;z-index:9999;background:#502f1d;color:white;padding:10px;text-align:center;font:600 14px system-ui">LABORATOIRE PRIVÉ · Données fictives uniquement · Aucun envoi réel</div>';
const scrub='<script src="/qa-guard.js" defer></script>';
const guard='document.addEventListener("click",e=>{const a=e.target.closest("a[href]");if(!a)return;let u;try{u=new URL(a.href,location.href)}catch{return}if(u.origin!==location.origin){e.preventDefault();alert("Lien extérieur désactivé dans le laboratoire.")}},true);if("serviceWorker"in navigator){navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister()))).catch(()=>{})}';
function json(res,status,obj){res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(obj))}
async function readJson(req){let s="";for await(const chunk of req){s+=chunk;if(s.length>8192)throw new Error("request too big")}return JSON.parse(s||"{}")}
const server=http.createServer(async(req,res)=>{
 res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive");
 res.setHeader("Cache-Control","no-store");
 res.setHeader("Referrer-Policy","no-referrer");
 res.setHeader("X-Content-Type-Options","nosniff");
 res.setHeader("Content-Security-Policy",toolbar?toolbarCsp:lockedCsp);
 const url=new URL(req.url,"http://laboratory.invalid"),p=url.pathname;
 try{
  if(p==="/robots.txt"){res.end("User-agent: *\nDisallow: /\n");return}
  if(p==="/qa-guard.js"){res.setHeader("Content-Type","application/javascript");res.end(guard);return}
  if(p==="/service-worker.js"){res.writeHead(404);res.end();return}
  if(p==="/site/hubspot-tracking.js"){res.setHeader("Content-Type","application/javascript");res.end("window.PGIAnalytics=Object.freeze({track:()=>false,identify:()=>false});window.PGITrackingPreferences={status:()=> 'rejected'};");return}
  if(p==="/api/v1/health")return json(res,200,{mode:"laboratoire",real_services:false,external_requests:false,production_data:false,vercel_toolbar_ui_allowed:toolbar});
  if(p==="/api/v1/public/vercel-sva-diagnostic"){
   if(req.method==="GET")return json(res,200,{enabled:true,mode:"simulation"});
   if(req.method==="POST")return json(res,200,await analyzeSvaDiagnostic(await readJson(req),{env:{}}));
  }
  if(p==="/api/v1/public/referral-program"&&req.method==="GET")return json(res,200,{enabled:false});
  if(p==="/api/v1/public/hubspot/lead"&&req.method==="POST"){
   const input=await readJson(req);
   if(input.processing_consent!==true)return json(res,400,{accepted:false});
   // No persistence, no email and no real dossier. Do not retain or print inputs.
   return json(res,202,{accepted:true,dossier_created:true,access_email_sent:false,simulation:true});
  }
  if(p==="/api/v1/public/contact"&&req.method==="POST"){await readJson(req);return json(res,202,{accepted:true,simulation:true,crm_sync:false});}
  if(p.startsWith("/api/"))return json(res,403,{error:"LABORATOIRE_SANS_SERVICE_REEL"});
  if(p==="/client.html"&&url.searchParams.get("opening")==="received"){
   res.setHeader("Content-Type",types[".html"]);res.end('<!doctype html><html lang="fr"><meta charset="utf-8"><title>Accusé de réception de test</title><body>'+banner+'<main><h1>Demande simulée reçue</h1><p>Aucun dossier, compte ni paiement réel créé.</p><a href="/">Retour au laboratoire</a></main></body></html>');return;
  }
  if(!["GET","HEAD"].includes(req.method))return json(res,405,{error:"LABORATOIRE_LECTURE"});
  const isPage=allowedPages.has(p);
  const isAsset=/^\/(?:assets|site)\/[a-zA-Z0-9._/-]+\.(?:js|css|webp|png|svg|ico|json)$/.test(p)&&!p.split("/").includes("..");
  if(!isPage&&!isAsset){res.writeHead(404);res.end("Page non incluse dans le laboratoire.");return}
  const file=path.resolve(root,"."+p+(isPage?"index.html":""));
  if(!file.startsWith(root+path.sep))return json(res,403,{error:"PATH"});
  let bytes=await fs.readFile(file);
  const ext=path.extname(file);res.setHeader("Content-Type",types[ext]||"application/octet-stream");
  if(isPage)bytes=Buffer.from(bytes.toString("utf8").replace(/<body([^>]*)>/i,"<body$1>"+banner+scrub));
  res.end(req.method==="HEAD"?undefined:bytes);
 }catch(_err){if(!res.headersSent)res.writeHead(404);res.end("Test non disponible.");}
});
server.listen(Number(process.env.PORT||8080),local?"127.0.0.1":"0.0.0.0");
