// Read-only, deterministic control of provider costs. All amounts EUR HT in
// integer micro-euros. Inputs are documentary assumptions, never proof of funds.
import {createHash} from "node:crypto";
import {calculateTerminationCost} from "./economic-voice-routing.mjs";
const MAX=1000000000000;
const REF=/^[A-Za-z0-9][A-Za-z0-9_.:/-]{1,159}$/;
const fail=code=>{throw Object.assign(new Error("PGI_COST_"+code),{code:"PGI_COST_"+code,status:422});};
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
function shape(x,keys,label){if(!obj(x)||Object.keys(x).some(k=>!keys.includes(k)))fail("INVALID_"+label);return x;}
function ref(v){if(typeof v!=="string"||!REF.test(v))fail("REFERENCE");return v;}
function int(v,min=0,max=MAX){if(!Number.isSafeInteger(v)||v<min||v>max)fail("AMOUNT_OR_COUNT");return v;}
function sum(a){const n=a.reduce((s,v)=>s+BigInt(v),0n);if(n>BigInt(Number.MAX_SAFE_INTEGER)||n< -BigInt(Number.MAX_SAFE_INTEGER))fail("OVERFLOW");return Number(n);}
function arr(v,max=1000){if(!Array.isArray(v)||v.length>max)fail("ROWS");return v;}
function scope(x){if(x.business_unit!=="audiotel_platform"||x.currency!=="EUR")fail("SCOPE");}
function month(v){if(typeof v!=="string"||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(v))fail("PERIOD");return v;}
function digest(v){return createHash("sha256").update(JSON.stringify(v)).digest("hex");}
function indexed(rows,parse){const m=new Map();for(const raw of rows){const r=parse(raw);if(m.has(r.charge_reference))fail("DUPLICATE_CHARGE");m.set(r.charge_reference,r);}return m;}
// For recurring or one-off charges, quantity is integer and explicit.
// For voice termination, reuse the existing contract rounding implementation.
function expectedLine(x){
 shape(x,["charge_reference","contract_version","kind","quantity","unit_micro_eur","voice"],"EXPECTED_LINE");
 const charge_reference=ref(x.charge_reference),contract_version=ref(x.contract_version);
 if(x.kind==="voice"){
  if(x.quantity!==undefined||x.unit_micro_eur!==undefined)fail("DOUBLE_COUNT_VOICE");
  shape(x.voice,["duration_seconds","minimum_billable_seconds","billing_increment_seconds","rate_micro_eur_per_min","connection_fee_micro_eur","connected"],"VOICE");
  return {charge_reference,contract_version,kind:x.kind,amount_micro_eur:calculateTerminationCost(x.voice).estimated_cost_micro_eur};
 }
 if(!["recurring","one_off","credit"].includes(x.kind)||x.voice!==undefined)fail("CHARGE_KIND");
 const qty=int(x.quantity,0,1000000000),rate=int(x.unit_micro_eur);
 const n=BigInt(qty)*BigInt(rate);
 if(n>BigInt(MAX))fail("LINE_OVERFLOW");
 return {charge_reference,contract_version,kind:x.kind,amount_micro_eur:Number(n)*(x.kind==="credit"?-1:1)};
}
function billedLine(x){
 shape(x,["charge_reference","contract_version","amount_micro_eur"],"INVOICE_LINE");
 return {charge_reference:ref(x.charge_reference),contract_version:ref(x.contract_version),amount_micro_eur:int(x.amount_micro_eur,-MAX,MAX)};
}
export function auditCarrierInvoice(input={}){
 shape(input,["business_unit","currency","period","carrier_reference","invoice_reference","expected_contract_lines","invoice_lines","declared_invoice_total_micro_eur","contract_coverage_claimed"],"INVOICE");scope(input);
 const period=month(input.period),carrier=ref(input.carrier_reference),invoice=ref(input.invoice_reference);
 const expected=indexed(arr(input.expected_contract_lines),expectedLine),billed=indexed(arr(input.invoice_lines),billedLine);
 const declared=int(input.declared_invoice_total_micro_eur,-MAX,MAX);
 if(!billed.size)fail("INVOICE_EMPTY");
 const billedTotal=sum([...billed.values()].map(x=>x.amount_micro_eur));
 const expectedTotal=sum([...expected.values()].map(x=>x.amount_micro_eur));
 const rows=[...new Set([...expected.keys(),...billed.keys()])].sort().map(key=>{
  const e=expected.get(key),b=billed.get(key),delta=(b?.amount_micro_eur??0)-(e?.amount_micro_eur??0);
  const versionMismatch=!!e&&!!b&&e.contract_version!==b.contract_version;
  const status=!e?"unmapped_charge":!b?"missing_invoice_line":versionMismatch?"contract_version_mismatch":delta>0?"possible_overcharge":delta<0?"possible_undercharge":"matched";
  // Unmapped or version-conflicting charges must be reviewed, not called debt.
  return Object.freeze({charge_reference:key,expected_micro_eur:e?.amount_micro_eur??null,invoiced_micro_eur:b?.amount_micro_eur??null,delta_micro_eur:delta,status});
 });
 const blockers=[];
 if(!expected.size||input.contract_coverage_claimed!==true)blockers.push("contract_or_usage_coverage_unconfirmed");
 if(billedTotal!==declared)blockers.push("invoice_total_mismatch");
 if(rows.some(x=>x.status!=="matched"))blockers.push("line_discrepancies");
 const over=sum(rows.filter(x=>x.status==="possible_overcharge"||(x.status==="missing_invoice_line"&&x.expected_micro_eur<0)).map(x=>x.delta_micro_eur));
 const unknown=sum(rows.filter(x=>x.status==="unmapped_charge"||x.status==="contract_version_mismatch").map(x=>Math.max(0,x.invoiced_micro_eur??0)));
 return Object.freeze({schema_version:"pgi-carrier-invoice-review/1",currency:"EUR",period,carrier_reference:carrier,invoice_reference:invoice,expected_total_micro_eur:expectedTotal,invoiced_total_micro_eur:billedTotal,declared_total_micro_eur:declared,
  possible_overcharge_or_missing_credit_micro_eur:over,unmapped_or_version_conflict_positive_charges_micro_eur:unknown,net_difference_micro_eur:sum([billedTotal,-expectedTotal]),rows:Object.freeze(rows),blockers:Object.freeze(blockers),
  digest:digest([carrier,period,invoice,declared,rows]),status:blockers.length?"review_required":"documentary_match_only",contract_authenticated:false,usage_completeness_verified:false,claim_amount_verified:false,accounting_write_authorized:false,payment_authorized:false,complaint_sent:false});
}
// Own commission only. Publisher funds never count as PGI revenue. Fixed,
// recurring and fraud provisions must be explicit, including explicit zeros.
export function reviewCarrierMargin(input={}){
 shape(input,["business_unit","currency","period","carrier_reference","billable_seconds","own_commission_micro_eur","network_micro_eur","media_micro_eur","payment_micro_eur","other_variable_micro_eur","fraud_provision_micro_eur","fixed_micro_eur","private_target_micro_eur_per_min","previous_comparable"],"MARGIN");scope(input);
 const period=month(input.period),carrier=ref(input.carrier_reference);
 const seconds=int(input.billable_seconds,0,100000000000);
 const revenue=int(input.own_commission_micro_eur);
 const costs=sum(["network_micro_eur","media_micro_eur","payment_micro_eur","other_variable_micro_eur","fraud_provision_micro_eur","fixed_micro_eur"].map(k=>int(input[k])));
 const contribution=sum([revenue,-costs]);
 const target=input.private_target_micro_eur_per_min==null?null:int(input.private_target_micro_eur_per_min,0,100000000);
 const scaled=BigInt(contribution)*60n;
 // Round down conservatively (including negative amounts).
 const perMin=seconds?Number(scaled>=0n?scaled/BigInt(seconds):-((-scaled+BigInt(seconds)-1n)/BigInt(seconds))):null;
 if(perMin!==null&&!Number.isSafeInteger(perMin))fail("MARGIN_OVERFLOW");
 const targetMet=seconds&&target!==null?scaled>=BigInt(target)*BigInt(seconds):null;
 let prior=null;
 if(input.previous_comparable!=null){
  const p=shape(input.previous_comparable,["period","billable_seconds","contribution_micro_eur","same_contract_scope"],"PRIOR");
  const priorPeriod=month(p.period),priorSec=int(p.billable_seconds,1,100000000000),priorAmount=int(p.contribution_micro_eur,-MAX,MAX);
  if(priorPeriod>=period||p.same_contract_scope!==true)fail("PRIOR_NOT_COMPARABLE");
  const priorScaled=BigInt(priorAmount)*60n;
  prior=Number(priorScaled>=0n?priorScaled/BigInt(priorSec):-((-priorScaled+BigInt(priorSec)-1n)/BigInt(priorSec)));
  if(!Number.isSafeInteger(prior))fail("MARGIN_OVERFLOW");
 }
 const alerts=[];
 if(!seconds)alerts.push("no_billable_volume");
 if(contribution<0)alerts.push("negative_contribution");
 if(targetMet===false)alerts.push("private_target_not_met");
 if(target===null)alerts.push("private_target_not_configured");
 if(prior!==null&&perMin!==null&&perMin<prior)alerts.push("contribution_per_minute_declined");
 return Object.freeze({schema_version:"pgi-carrier-margin-review/1",currency:"EUR",period,carrier_reference:carrier,billable_seconds:seconds,own_commission_micro_eur:revenue,all_in_cost_micro_eur:costs,contribution_before_tax_micro_eur:contribution,contribution_per_minute_micro_eur:perMin,previous_comparable_per_minute_micro_eur:prior,private_target_met:targetMet,alerts:Object.freeze(alerts),source_authenticated:false,personal_net_profit_verified:false,tariff_change_authorized:false,routing_change_authorized:false,payment_authorized:false});
}
