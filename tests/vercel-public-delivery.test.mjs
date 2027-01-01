import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {brotliDecompressSync,gunzipSync} from 'node:zlib';
import {createStaticSiteHandler} from '../backend/src/static-site.mjs';
import {securityHeaders} from '../backend/src/http.mjs';

// Real HTTP fixture without credentials, any database, or external traffic.
test('public editorial delivery compresses exact markup, sets safe cache headers, and respects publication switches',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'pgi-public-delivery-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const html='<!doctype html><html lang="fr">'+ '<p>Information commerciale Audiotel, sans données personnelles.</p>'.repeat(250)+'</html>';
  const samples={'solutions-audiotel/index.html':html,'demande-ouverture/index.html':html,'client.html':html,'cockpit.html':html,'assets/config.js':'const test=1;', 'site/distribution-sva/telecom-hero.webp':'image fictive'};
  for(const [name,data] of Object.entries(samples)){const dest=path.join(root,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,data);}
  let visible=true;
  const handler=createStaticSiteHandler(root,{getDirectSvaWebsiteState:async()=>({publication_authorized:visible})});
  const server=http.createServer(async(req,res)=>{securityHeaders(res);if(!await handler(req,res,new URL(req.url,'http://localhost').pathname)){res.writeHead(404,{'Cache-Control':'no-store'});res.end();}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve)); t.after(()=>new Promise(resolve=>server.close(resolve)));
  const query=(url,headers={},method='GET')=>new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:url,method,headers},res=>{const parts=[];res.on('data',x=>parts.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(parts)}));});req.on('error',reject);req.end();});
  const identity=await query('/solutions-audiotel/',{'Accept-Encoding':'identity'});
  const br=await query('/solutions-audiotel/',{'Accept-Encoding':'br'});
  const gz=await query('/solutions-audiotel/',{'Accept-Encoding':'gzip'});
  assert.equal(identity.status,200);assert.equal(identity.body.toString(),html);
  assert.equal(br.status,200);assert.equal(br.headers['content-encoding'],'br');assert.equal(brotliDecompressSync(br.body).toString(),html);
  assert.equal(gz.headers['content-encoding'],'gzip');assert.equal(gunzipSync(gz.body).toString(),html);
  assert.ok(br.body.length<identity.body.length/2);assert.ok(gz.body.length<identity.body.length/2);
  assert.equal(br.headers['vercel-cdn-cache-control'],'public, s-maxage=300, stale-while-revalidate=30');
  assert.equal(br.headers['cache-control'],'public, max-age=0, s-maxage=120, stale-while-revalidate=30');
  assert.match(br.headers.etag,/^W\/"sha256-/);assert.equal(identity.headers.etag,br.headers.etag);
  assert.equal(br.headers.vary,'Accept-Encoding');assert.equal(identity.headers.vary,'Accept-Encoding');
  const conditional=await query('/solutions-audiotel/',{'If-None-Match':br.headers.etag,'Accept-Encoding':'gzip'});
  assert.equal(conditional.status,304);assert.equal(conditional.headers.vary,'Accept-Encoding');assert.equal(conditional.body.length,0);
  const head=await query('/solutions-audiotel/',{'Accept-Encoding':'br'},'HEAD');assert.equal(head.body.length,0);assert.equal(Number(head.headers['content-length']),br.body.length);
  for(const url of ['/demande-ouverture/','/client.html','/assets/config.js','/api/v1/health']){const r=await query(url,{'Accept-Encoding':'br'});assert.match(r.headers['cache-control'],/no-store/);assert.equal(r.headers['vercel-cdn-cache-control'],undefined);assert.equal(r.headers['content-encoding'],undefined);}
  for(const url of ['/cockpit','/cockpit.html','/client.html']){const r=await query(url);assert.equal(r.status,200);assert.equal(r.headers['permissions-policy'],'camera=(), microphone=(self), geolocation=()');assert.match(r.headers['cache-control'],/no-store/);}
  for(const url of ['/solutions-audiotel/','/demande-ouverture/','/assets/config.js','/api/v1/health']){const r=await query(url);assert.equal(r.headers['permissions-policy'],'camera=(), microphone=(), geolocation=()');}
  let asset=await query('/site/distribution-sva/telecom-hero.webp?v=release');assert.equal(asset.status,200);assert.equal(asset.headers['cache-control'],'no-store');assert.equal(asset.headers.etag,undefined);
  visible=false; asset=await query('/site/distribution-sva/telecom-hero.webp?v=release');assert.equal(asset.status,404);assert.equal(asset.headers['cache-control'],'no-store');
});

test('optimized photographs preserve file signatures and selected delivery budgets',()=>{
  const assets={'telecom-hero.webp':112000,'pole-telecom-skyline-reference.webp':74000,'pgi-telecom-supervision-infrastructure-reseau.webp':156000,'pgi-telecom-pole-telecom-reseau-supervision-infrastructures.webp':190000};
  for(const [name,limit] of Object.entries(assets)){const b=fs.readFileSync(path.join('site/distribution-sva',name));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<=limit,`${name} ${b.length}>${limit}`);}
});
