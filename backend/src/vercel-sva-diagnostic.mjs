// Isolated optional acquisition feature. No CRM, billing, client or scheduler mutations.
const MODEL='google/gemini-2.5-flash-lite';
const GOALS=['reversement','portabilite','frais','conditions'];
const FOCUS=['compare','port','fees','eligibility'];
const isNum=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max&&Math.abs(v*100-Math.round(v*100))<1e-5;
const fail=(code,status=400)=>{const e=new Error(code);e.code=code;e.status=status;e.expose=true;throw e;};
export function validateSvaDiagnostic(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!['minutes','reversement','fees','goal','consent'].includes(k)))fail('INVALID_DIAGNOSTIC');
 if(!Number.isSafeInteger(raw.minutes)||raw.minutes<1||raw.minutes>10000000||!isNum(raw.reversement,0,10000000)||!isNum(raw.fees,0,1000000)||!GOALS.includes(raw.goal)||raw.consent!==true)fail('INVALID_DIAGNOSTIC');
 return {minutes:raw.minutes,reversement:raw.reversement,fees:raw.fees,goal:raw.goal};
}
export function diagnosticFacts(input){
 const net=Math.round((input.reversement-input.fees)*100)/100;
 return {reversement_per_minute:Math.round(input.reversement/input.minutes*10000)/10000,net_month:net,net_per_minute:Math.round(net/input.minutes*10000)/10000,sensitivity_one_cent:Math.round(input.minutes*0.01*100)/100,comparison:'hypothetical_only'};
}
const recommendations={
 compare:'À volume égal, comparez le montant net réellement reversé par minute, sur le même palier tarifaire et la même période. Demandez une proposition chiffrée avant toute décision.',
 port:'Vérifiez que le numéro et le titulaire sont éligibles au portage. Demandez un calendrier de transfert et les conditions auprès des opérateurs concernés avant de résilier.',
 fees:'Vérifiez les frais mensuels, seuils et frais supplémentaires sur vos relevés. Un tarif facial ne suffit pas : comparez le montant net de tous les frais récurrents.',
 eligibility:'Vérifiez le type de numéro, l’usage, les conditions contractuelles et les justificatifs. Faites étudier le dossier avant tout engagement.'
};
const defaultFocus={reversement:'compare',portabilite:'port',frais:'fees',conditions:'eligibility'};
export function diagnosticAvailable(env=process.env){
 // The separate, dedicated key must have a confirmed <= $4.50 monthly budget
 // and purchasing/auto-recharge disabled; no shared API key or fallback model.
 return env.PGI_VERCEL_DIAGNOSTIC_ENABLED==='1'&&env.PGI_VERCEL_DIAGNOSTIC_BUDGET_CONFIRMED==='1'&&typeof env.PGI_VERCEL_DIAGNOSTIC_API_KEY==='string'&&env.PGI_VERCEL_DIAGNOSTIC_API_KEY.length>20;
}
export async function analyzeSvaDiagnostic(raw,{env=process.env,fetchImpl=fetch}={}){
 const input=validateSvaDiagnostic(raw),facts=diagnosticFacts(input),base=defaultFocus[input.goal];
 const reply=(focus,other,source)=>({facts,source,focus,recommendations:[recommendations[focus],recommendations[other]],next_path:'/demande-ouverture/?type=portabilite'});
 const fallback=()=>reply(base,base==='compare'?'port':'compare','calcul_local');
 if(!diagnosticAvailable(env))return fallback();
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5500);
 try{
  // No names, phone, email, contract, text or customer identifier is collected.
  const r=await fetchImpl('https://ai-gateway.vercel.sh/v1/chat/completions',{method:'POST',redirect:'error',signal:ctrl.signal,headers:{Authorization:'Bearer '+env.PGI_VERCEL_DIAGNOSTIC_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:MODEL,temperature:0,max_tokens:80,messages:[{role:'system',content:'Tu es un expert commercial SVA B2B. Choisis exactement deux priorités différentes parmi compare (reversement net), port (portabilité), fees (frais), eligibility (conditions), adaptées aux chiffres anonymes et à la demande. Aucune invention de tarif, aucune promesse. Réponds uniquement en JSON {"focus":"...","other":"..."}.'},{role:'user',content:JSON.stringify({goal:input.goal,minutes:input.minutes,reversement_per_minute:facts.reversement_per_minute,net_per_minute:facts.net_per_minute,fees:input.fees,sensitivity_one_cent:facts.sensitivity_one_cent})}],response_format:{type:'json_object'}})});
  if(!r.ok)return fallback();
  const text=await r.text();if(text.length>10000)return fallback();
  const value=JSON.parse(JSON.parse(text)?.choices?.[0]?.message?.content||'null');
  if(!value||Object.keys(value).some(k=>!['focus','other'].includes(k))||!FOCUS.includes(value.focus)||!FOCUS.includes(value.other)||value.focus===value.other)return fallback();
  return reply(value.focus,value.other,'ia_vercel');
 }catch{return fallback()}finally{clearTimeout(timer)}
}
