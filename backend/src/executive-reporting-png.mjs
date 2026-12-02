// Small deterministic RGB PNGs using Node's built-in compression.
// The email always includes the corresponding numeric HTML chart/table.
// Nothing is uploaded or fetched to produce these optional illustrations.
import {deflateSync} from "node:zlib";
import {money,numeric,REPORT_SOURCE} from "./executive-reporting-data.mjs";
const W=600,H=190;
const COLORS={navy:[16,36,61],blue:[57,118,184],green:[24,121,78],grey:[102,112,133],pale:[224,230,238],red:[180,35,24]};
const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function chunk(type,data){
 const name=Buffer.from(type,"ascii"),length=Buffer.alloc(4),crc=Buffer.alloc(4);
 length.writeUInt32BE(data.length);
 let value=0xffffffff;
 for(const b of name)value=crcTable[(value^b)&255]^(value>>>8);
 for(const b of data)value=crcTable[(value^b)&255]^(value>>>8);
 crc.writeUInt32BE((value^0xffffffff)>>>0);
 return Buffer.concat([length,name,data,crc]);
}
function canvas(){
 const pixels=Buffer.alloc(W*H*3,255);
 const set=(x,y,color)=>{
  x=Math.round(x);y=Math.round(y);if(x<0||x>=W||y<0||y>=H)return;
  const i=(y*W+x)*3;pixels[i]=color[0];pixels[i+1]=color[1];pixels[i+2]=color[2];
 };
 function line(x1,y1,x2,y2,color,width=1){
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(x2-x1),Math.abs(y2-y1))));
  for(let i=0;i<=steps;i++){const x=x1+(x2-x1)*i/steps,y=y1+(y2-y1)*i/steps;for(let a=-width;a<=width;a++)for(let b=-width;b<=width;b++)set(x+a,y+b,color);}
 }
 function png(){
  const raw=Buffer.alloc((W*3+1)*H);
  for(let y=0;y<H;y++)pixels.copy(raw,y*(W*3+1)+1,y*W*3,(y+1)*W*3);
  const header=Buffer.alloc(13);header.writeUInt32BE(W,0);header.writeUInt32BE(H,4);header[8]=8;header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",deflateSync(raw,{level:6})),chunk("IEND",Buffer.alloc(0))]);
 }
 return {set,line,png};
}
const known=v=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER;
export function localLinePng(points){
 if(!Array.isArray(points)||points.length<2||points.length>31||!points.some((p,i)=>i>0&&known(p?.value)&&known(points[i-1]?.value)))return null;
 const vals=points.filter(p=>known(p?.value)).map(p=>p.value);
 const low=Math.min(0,...vals),high=Math.max(0,...vals);
 // A flat zero series is already represented more precisely by the HTML table.
 if(low===high)return null;
 const plot=canvas(),x=i=>20+i*(W-40)/(points.length-1),y=v=>H-20-(v-low)/(high-low)*(H-40);
 for(let i=0;i<=4;i++)plot.line(20,20+i*(H-40)/4,W-20,20+i*(H-40)/4,COLORS.pale,0);
 plot.line(20,y(0),W-20,y(0),COLORS.grey,0);
 for(let i=0;i<points.length;i++){
  const v=points[i]?.value;
  if(!known(v))continue;
  const previous=points[i-1]?.value;
  if(i&&known(previous))plot.line(x(i-1),y(previous),x(i),y(v),COLORS.blue,1);
  plot.line(x(i),y(v),x(i),y(v),COLORS.navy,2);
 }
 return plot.png();
}
export function localPiePng(connected,total){
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(connected)||total<=0||connected<0||connected>total)return null;
 const ratio=connected/total,plot=canvas(),cx=W/2,cy=H/2,r=H/2-12;
 for(let y=Math.floor(cy-r);y<=cy+r;y++)for(let x=Math.floor(cx-r);x<=cx+r;x++){
  const dx=x-cx,dy=y-cy;if(dx*dx+dy*dy>r*r)continue;
  const angle=(Math.atan2(dx,-dy)+2*Math.PI)%(2*Math.PI);
  plot.set(x,y,angle<ratio*2*Math.PI?COLORS.blue:COLORS.grey);
 }
 return plot.png();
}
export function buildLocalReportImages(snapshot={},date=""){
 const out=[],attachments=[];
 function append(section,id,title,period,source,legend,values,png){
  if(!png||png.length>200000)return;
  out.push({section,id,title,period,source,legend,values});
  attachments.push({filename:id+".png",content_type:"image/png",content_id:id,content:png.toString("base64")});
 }
 try{
  const points=snapshot.reporting?.series30;
  if(Array.isArray(points)){
   append(6,"pgi-ca-history","Courbe du CA HT comptabilisé","30 jours calendaires, jour courant provisoire",REPORT_SOURCE,"Bleu : EUR HT enregistrés ; gris : ligne zéro ; absence de point = N/D. Les lacunes ne sont pas interpolées.",points.map(p=>p.label+" "+money(p.value)).join(" | "),localLinePng(points));
  }
  const total=snapshot.system?.calls_total,connected=snapshot.system?.calls_connected;
  if(Number.isSafeInteger(total)&&total>0&&Number.isSafeInteger(connected)&&connected>=0&&connected<=total){
   append(5,"pgi-call-mix","Répartition des appels enregistrés","Journée "+date+" (provisoire)","Neon / calls","Bleu : connectés ; gris : autres états. Total des appels enregistrés, pas un SLA.", "Connectés : "+numeric(connected)+" ("+numeric(100*connected/total)+" %) ; autres : "+numeric(total-connected)+" ("+numeric(100*(total-connected)/total)+" %) ; total : "+numeric(total)+" appels.",localPiePng(connected,total));
  }
 }catch{/* Graphical fallback remains available as HTML, never block the send. */}
 return {images:out,attachments};
}
