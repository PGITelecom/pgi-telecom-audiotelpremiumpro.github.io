// Standalone documentary decision support. No network, database or production writes.
import {evaluateDirectSvaOperatorPreparation} from "./direct-sva-operator-readiness.mjs";
import {forecastDirectSvaLiquidity,compareDirectSvaCdrEvidence} from "./direct-sva-operating-controls.mjs";
import {reviewDirectSvaInternalAssurance} from "./direct-sva-internal-assurance.mjs";

const METRICS=Object.freeze(["number_rights","collection_contract","national_reach","sip_cdr_acceptance","portability","payment_compliance","security_sla","settlement_reconciliation"]);
const LIMIT=1000000000000;
const int=(v,min=0,max=LIMIT)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const label=v=>typeof v==="string"&&v.trim().length>0&&v.length<=160;
function date(v){if(typeof v!=="string"||!/^20\d\d-\d\d-\d\d$/.test(v))return null;const t=Date.parse(v+"T00:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?t:null;}
function validProof(p,asOf){const c=date(p?.checked_on),e=date(p?.valid_until);return p?.verified===true&&label(p.reference)&&/^[a-f0-9]{64}$/.test(p.document_sha256||"")&&c!==null&&c<=asOf&&e!==null&&e>=asOf;}
function safe(n){if(n>BigInt(Number.MAX_SAFE_INTEGER)||n< -BigInt(Number.MAX_SAFE_INTEGER))throw new RangeError("AMOUNT_OVERFLOW");return Number(n);}
function ceilDiv(n,d){return (n+d-1n)/d;}
const costFields=["publisher_micro_eur_per_min","upstream_deduction_micro_eur_per_min","technical_micro_eur_per_min","psp_micro_eur_per_min","other_variable_micro_eur_per_min","fixed_monthly_micro_eur","minimum_monthly_increment_micro_eur","activation_micro_eur_per_number","deactivation_micro_eur_per_number","portability_micro_eur_per_number","other_monthly_micro_eur"];
export function compareDirectSvaOffers(input={}){
 if(input.business_unit!=="direct_sva"||input.currency!=="EUR"||input.basis!=="HT")throw new TypeError("INVALID_SCOPE");
 const asOf=date(input.as_of);if(asOf===null)throw new TypeError("INVALID_AS_OF");
 const scenarios=input.scenarios,offers=input.offers,policy=input.policy;
 if(!Array.isArray(scenarios)||!scenarios.length||scenarios.length>30||!Array.isArray(offers)||offers.length>100)throw new TypeError("INVALID_INPUT");
 if(!policy||!int(policy.min_margin_micro_eur_per_min)||!int(policy.max_settlement_days,0,365)||!int(policy.min_availability_bps,0,10000)||typeof policy.require_no_fixed_fees!=="boolean"||typeof policy.require_no_exclusivity!=="boolean")throw new TypeError("INVALID_POLICY");
 const scenarioIds=new Set(),offerIds=new Set();
 for(const s of scenarios){if(!label(s?.id)||scenarioIds.has(s.id)||!int(s.connected_minutes,1,1000000000)||!["activations","deactivations","portabilities"].every(k=>int(s[k],0,1000000)))throw new TypeError("INVALID_SCENARIO");scenarioIds.add(s.id);}
 const rows=offers.map(o=>{
  if(!label(o?.id)||offerIds.has(o.id))throw new TypeError("DUPLICATE_OR_INVALID_OFFER");offerIds.add(o.id);
  const missing=[],blocks=[];
  for(const key of METRICS)if(!validProof(o.evidence?.[key],asOf))missing.push(key);
  if(!validProof(o.evidence?.commercial_terms,asOf))missing.push("commercial_terms");
  if(o.rate_basis!=="connected_minute_normalized"||o.fee_basis!=="incremental_no_double_count")missing.push("comparable_contract_basis");
  for(const k of ["gross_receipt_micro_eur_per_min",...costFields])if(!int(o[k]))missing.push(k);
  if(!int(o.settlement_days,0,365))missing.push("settlement_days");
  if(!int(o.availability_bps,0,10000))missing.push("availability_bps");
  if(typeof o.exclusive!=="boolean")missing.push("exclusive");
  if(missing.length)return {id:o.id,status:"incomplete",missing,blocks,scenarios:[],rank:null};
  if(o.settlement_days>policy.max_settlement_days)blocks.push("settlement_delay");
  if(o.availability_bps<policy.min_availability_bps)blocks.push("availability");
  if(policy.require_no_exclusivity&&o.exclusive)blocks.push("exclusivity");
  if(policy.require_no_fixed_fees&&["fixed_monthly_micro_eur","minimum_monthly_increment_micro_eur","activation_micro_eur_per_number","deactivation_micro_eur_per_number"].some(k=>o[k]!==0))blocks.push("fixed_or_lifecycle_fees");
  const results=scenarios.map(s=>{
   const minutes=BigInt(s.connected_minutes),gross=minutes*BigInt(o.gross_receipt_micro_eur_per_min);
   const variable=minutes*costFields.slice(0,5).reduce((a,k)=>a+BigInt(o[k]),0n);
   const fixed=["fixed_monthly_micro_eur","minimum_monthly_increment_micro_eur","other_monthly_micro_eur"].reduce((a,k)=>a+BigInt(o[k]),0n);
   const lifecycle=BigInt(s.activations)*BigInt(o.activation_micro_eur_per_number)+BigInt(s.deactivations)*BigInt(o.deactivation_micro_eur_per_number)+BigInt(s.portabilities)*BigInt(o.portability_micro_eur_per_number);
   const contribution=gross-variable-fixed-lifecycle;
   const perMinute=contribution>=0n?contribution/minutes: -ceilDiv(-contribution,minutes);
   return {id:s.id,receipts_micro_eur:safe(gross),costs_micro_eur:safe(variable+fixed+lifecycle),contribution_micro_eur:safe(contribution),margin_micro_eur_per_min:safe(perMinute),floor_met:contribution>=minutes*BigInt(policy.min_margin_micro_eur_per_min)};
  });
  if(results.some(s=>!s.floor_met))blocks.push("margin_floor");
  return {id:o.id,status:blocks.length?"blocked":"review_candidate",missing,blocks,scenarios:results,worst_margin_micro_eur_per_min:Math.min(...results.map(s=>s.margin_micro_eur_per_min)),settlement_days:o.settlement_days,availability_bps:o.availability_bps,rank:null};
 });
 const ranked=rows.filter(r=>r.status==="review_candidate").sort((a,b)=>b.worst_margin_micro_eur_per_min-a.worst_margin_micro_eur_per_min||a.settlement_days-b.settlement_days||b.availability_bps-a.availability_bps||a.id.localeCompare(b.id,"en"));
 ranked.forEach((r,i)=>{r.rank=i+1;});
 return {business_unit:"direct_sva",currency:"EUR",basis:"HT",as_of:input.as_of,kind:"documentary_scenario_not_actual_profit",review_candidates:ranked.map(r=>r.id),offers:rows,selection_authorized:false,activation_authorized:false,payout_authorized:false};
}
export function prepareDirectSvaLaunchReview(input={}){
 const at=date(input.as_of);if(at===null)throw new TypeError("INVALID_AS_OF");
 const regulatory=evaluateDirectSvaOperatorPreparation({evidence:input.operator_evidence},new Date(at+86399999));
 const commercial=compareDirectSvaOffers(input);
 const reviewEligible=regulatory.eligible_for_independent_go_no_go_review&&commercial.review_candidates.length>0;
 return {regulatory,commercial,eligible_for_independent_review:reviewEligible,activation_authorized:false,production_configuration_changed:false,number_allocation_authorized:false,payout_authorized:false,automatic_provisioning_enabled:false};
}

export function prepareDirectSvaManagementReview(input={}){
 const review=prepareDirectSvaLaunchReview(input);
 if(input.liquidity!=null&&input.liquidity.as_of!==input.as_of)throw new TypeError("LIQUIDITY_DATE_MISMATCH");
 const liquidity=input.liquidity==null?null:forecastDirectSvaLiquidity(input.liquidity);
 const cdr=input.cdr_review==null?null:compareDirectSvaCdrEvidence(input.cdr_review);
 if(input.internal_assurance!=null&&input.internal_assurance.as_of!==input.as_of)throw new TypeError("ASSURANCE_DATE_MISMATCH");
 const assurance=input.internal_assurance==null?null:reviewDirectSvaInternalAssurance(input.internal_assurance);
 return {...review,internal_assurance:assurance,operating_controls:{liquidity,cdr_review:cdr,missing:[...(liquidity?[]:["liquidity"]),...(cdr?[]:["cdr_review"])],execution_authorized:false}};
}
