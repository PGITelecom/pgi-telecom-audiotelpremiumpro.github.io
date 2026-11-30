// Offline acceptance evidence for the 089 tariff announcement. Not an MGIT generator,
// not a carrier event verifier, not a billing/routing authorization.
// Times are relative milliseconds from a single carrier-approved call trace.
const REF=/^[a-zA-Z0-9_.:/-]{8,160}$/;
const NUMBER=/^\+3389\d{7}$/;
const allowed=new Set(["business_unit","number","tariff_reference","announced_tariff_reference","unit","amount_ttc_micro_eur","announced_amount_ttc_micro_eur","announced_unit","trace_reference","mgit_start_ms","mgit_end_ms","first_billable_ms","caller_heard_complete","carrier_free_period_confirmed"]);
const error=code=>{throw Object.assign(new Error("SVA_MGIT_"+code),{code:"SVA_MGIT_"+code,status:422});};
const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<=86400000;
export function reviewSvaTariffEvidence(input={}){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!allowed.has(k)))error("INPUT");
 if(!["audiotel_platform","direct_sva"].includes(input.business_unit))error("BUSINESS_UNIT");
 if(typeof input.number!=="string"||!NUMBER.test(input.number))error("NUMBER");
 const blockers=[];
 const add=(when,code)=>{if(when)blockers.push(code);};
 add(!REF.test(typeof input.tariff_reference==="string"?input.tariff_reference:""),"contract_tariff_reference_missing");
 add(!REF.test(typeof input.trace_reference==="string"?input.trace_reference:""),"carrier_call_trace_missing");
 add(input.tariff_reference!==input.announced_tariff_reference,"tariff_version_mismatch");
 add(!["per_minute","per_call"].includes(input.unit),"billing_unit_unknown");
 add(input.unit!==input.announced_unit,"billing_unit_mismatch");
 add(!Number.isSafeInteger(input.amount_ttc_micro_eur)||input.amount_ttc_micro_eur<=0||input.amount_ttc_micro_eur>10000000,"contract_amount_missing_or_invalid");
 add(input.amount_ttc_micro_eur!==input.announced_amount_ttc_micro_eur,"announced_price_mismatch");
 const times=[input.mgit_start_ms,input.mgit_end_ms,input.first_billable_ms];
 if(!times.every(integer))blockers.push("trace_timing_missing_or_invalid");
 else {
  add(input.mgit_end_ms<=input.mgit_start_ms,"announcement_duration_invalid");
  add(input.first_billable_ms<input.mgit_end_ms,"billing_before_announcement_end");
 }
 add(input.caller_heard_complete!==true,"complete_audible_announcement_not_confirmed");
 add(input.carrier_free_period_confirmed!==true,"free_announcement_period_not_confirmed");
 return Object.freeze({schema_version:"pgi-sva-mgit-evidence/1",business_unit:input.business_unit,
  documentary_consistency:blockers.length===0,blockers:Object.freeze(blockers),
  carrier_trace_authenticated:false,contract_tariff_legality_verified:false,
  actual_mgit_acceptance_verified:false,billing_authorized:false,route_activation_authorized:false,
  next_action:"Obtain authenticated carrier trace, tariff and free-period acceptance; review AF2M requirements"});
}
