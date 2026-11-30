// A single staff-only entry point reusing the existing provider-neutral
// engines. No live operator adapter registration, no writes, no external I/O.
// The recovery operation may read the canonical PGI ledger through its existing
// bounded read-only adapter. No evidence is promoted to a verified fact.
import {createHash} from "node:crypto";
import {reviewCompetitiveProgram} from "./competitive-intelligence.mjs";
import {forecastRecordedContribution,reviewCustomerEconomics,prepareRecoveryCase} from "./intelligence-engine.mjs";
import {reviewServicePerformance,reviewSettlementCalendar,reviewCarrierQualityCost} from "./service-performance-assurance.mjs";
import {validateCarrierProfile} from "./carrier-profile-validation.mjs";
import {normalizeCarrierCsv} from "./carrier-csv-import.mjs";
import {normalizeCarrierExport} from "./carrier-export-normalizer.mjs";
import {reconcileWholesaleLedger,reconcileWholesalePreview} from "./wholesale-reconciliation-preview.mjs";
import {auditCarrierInvoice,reviewCarrierMargin} from "./carrier-cost-assurance.mjs";
import {planCarrierSwitchReview,reviewCarrierContractCalendar,reviewPortabilityCase,reviewTrafficTrend,reviewPublisherSignaletique,reviewNumberReuse} from "./carrier-lifecycle-assurance.mjs";
import {compareDirectSvaSupplierQuotes} from "./direct-sva-independence.mjs";
import {planAudiotelArcepBlock} from "../../telephony/prelaunch-not-active/arcep-block-planner.mjs";
import {estimateAudiotelSipCapacity} from "../../telephony/prelaunch-not-active/economics-capacity.mjs";
import {reviewSvaTariffEvidence} from "../../telephony/prelaunch-not-active/mgit-evidence.mjs";
import {validateVoiceFlow,simulateVoiceFlow} from "./voice-studio-domain.mjs";
import {reviewAudiotelDirectPayoutNegotiation} from "./audiotel-carrier-direct-payout-review.mjs";
import {planEconomicRouting} from "./economic-voice-routing.mjs";
import {evaluateWholesaleTiers} from "./wholesale-tier-economics.mjs";
const REF=/^[A-Za-z0-9][A-Za-z0-9_.:/-]{1,159}$/;
const bad=k=>{throw Object.assign(new Error("PGI_TELECOM_REVIEW_"+k),{code:"PGI_TELECOM_REVIEW_"+k,status:422});};
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const shape=(x,keys,k)=>{if(!obj(x)||Object.keys(x).some(v=>!keys.includes(v)))bad("INVALID_"+k);return x;};
function ref(v){if(typeof v!=="string"||!REF.test(v))bad("REFERENCE");return v;}
function normalizeProfileExport(input){
 shape(input,["business_unit","currency","profile","format","csv","delimiter","decimal_separator","rows"],"EXPORT");
 if(input.business_unit!=="audiotel_platform"||input.currency!=="EUR")bad("SCOPE");
 const profile=validateCarrierProfile(input.profile);
 if(!input.profile.capabilities.cdr)bad("CDR_NOT_SUPPORTED");
 const base={business_unit:"audiotel_platform",currency:"EUR",provider_key:profile.adapter_key,field_mapping:input.profile.cdr.fields};
 let result;
 if(input.format==="csv"){
  if(input.rows!==undefined)bad("MIXED_EXPORT_FORMAT");
  result=normalizeCarrierCsv({...base,csv:input.csv,delimiter:input.delimiter,decimal_separator:input.decimal_separator});
 }else if(input.format==="json"){
  if(input.csv!==undefined||input.delimiter!==undefined||input.decimal_separator!==undefined)bad("MIXED_EXPORT_FORMAT");
  result=normalizeCarrierExport({...base,rows:input.rows});
 }else bad("EXPORT_FORMAT");
 return {profile_review:profile,canonical_export:result,source_authenticated:false,external_connection_opened:false};
}
async function recoverRevenue(store,input){
 shape(input,["source","statement_reference","reconciliation"],"RECOVERY");
 const statement=ref(input.statement_reference);
 if(!obj(input.reconciliation)||input.reconciliation.business_unit!=="audiotel_platform"||input.reconciliation.currency!=="EUR")bad("RECOVERY_SCOPE");
 let result;
 if(input.source==="pgi_ledger")result=await reconcileWholesaleLedger(store,input.reconciliation);
 else if(input.source==="documentary_preview")result=reconcileWholesalePreview(input.reconciliation);
 else bad("RECOVERY_SOURCE");
 const disputed=result.rows.filter(x=>x.status!=="matched");
 const id=createHash("sha256").update(JSON.stringify([statement,result.digest,input.source])).digest("hex");
 return Object.freeze({schema_version:"pgi-revenue-recovery-review/1",statement_reference:statement,review_reference:id,reconciliation:result,discrepancy_count:disputed.length,
  possible_shortfall_micro_eur:result.gross_shortfall_micro_eur,possible_overage_micro_eur:result.gross_overage_micro_eur,
  next_action:disputed.length?"review_contract_and_complete_authenticated_statement_before_drafting_claim":"verify_statement_coverage_and_bank_settlement",
  claim_is_verified_receivable:false,publisher_or_pgi_allocation_verified:false,bank_receipt_verified:false,complaint_sent:false,payout_authorized:false});
}
export const TELECOM_REVIEW_OPERATIONS=Object.freeze(["carrier_profile","normalize_profile_export","supplier_comparison","margin","invoice_audit","revenue_recovery","carrier_switch","portability_review","number_inventory","number_reuse","capacity","contract_calendar","risk_trend","signaletique","mgit","voice_flow","direct_payout","economic_routing","volume_tiers","service_performance","settlement_calendar","carrier_quality_cost","contribution_forecast","customer_economics","recovery_case","competitive_program"]);
export async function reviewTelecomAutonomy(store,request={}){
 shape(request,["operation","input"],"REQUEST");
 if(!TELECOM_REVIEW_OPERATIONS.includes(request.operation)||!obj(request.input))bad("OPERATION");
 const p=request.input;
 let result;
 switch(request.operation){
  case "carrier_profile": result=validateCarrierProfile(p);break;
  case "normalize_profile_export":result=normalizeProfileExport(p);break;
  case "supplier_comparison":result=compareDirectSvaSupplierQuotes(p);break;
  case "margin":result=reviewCarrierMargin(p);break;
  case "invoice_audit":result=auditCarrierInvoice(p);break;
  case "revenue_recovery":result=await recoverRevenue(store,p);break;
  case "carrier_switch":result=planCarrierSwitchReview(p);break;
  case "portability_review":result=reviewPortabilityCase(p);break;
  case "number_inventory":result=planAudiotelArcepBlock(p);break;
  case "number_reuse":result=reviewNumberReuse(p);break;
  case "capacity":result=estimateAudiotelSipCapacity(p);break;
  case "contract_calendar":result=reviewCarrierContractCalendar(p);break;
  case "risk_trend":result=reviewTrafficTrend(p);break;
  case "signaletique":result=reviewPublisherSignaletique(p);break;
  case "mgit":result=reviewSvaTariffEvidence(p);break;
  case "voice_flow":
   shape(p,["business_unit","flow","simulation"],"VOICE_FLOW");
   if(p.business_unit!=="audiotel_platform"||!obj(p.flow))bad("VOICE_SCOPE");
   if(p.simulation!==undefined&&!obj(p.simulation))bad("VOICE_SIMULATION");
   const checked=validateVoiceFlow(p.flow);
   // Use existing simulator only; it is bounded by the validated flow.
   result={validation:checked,simulation:p.simulation===undefined?null:simulateVoiceFlow(p.flow,p.simulation),network_activation_authorized:false};
   break;
  case "direct_payout":result=reviewAudiotelDirectPayoutNegotiation(p);break;
  case "economic_routing":result=await planEconomicRouting(store,p);break;
  case "volume_tiers":result=evaluateWholesaleTiers(p);break;
  case "service_performance":result=reviewServicePerformance(p);break;
  case "settlement_calendar":result=reviewSettlementCalendar(p);break;
  case "carrier_quality_cost":result=reviewCarrierQualityCost(p);break;
  case "contribution_forecast":result=forecastRecordedContribution(p);break;
  case "customer_economics":result=reviewCustomerEconomics(p);break;
  case "recovery_case":result=prepareRecoveryCase(p);break;
  case "competitive_program":result=await reviewCompetitiveProgram(p,async(operation,input)=>(await reviewTelecomAutonomy(store,{operation,input})).result);break;
  default:bad("OPERATION");
 }
 return Object.freeze({schema_version:"pgi-telecom-autonomy-review/1",operation:request.operation,mode:"read_only_review",result,
  external_evidence_independently_verified:false,contract_execution_authorized:false,network_activation_authorized:false,number_assignment_authorized:false,payment_authorized:false,production_configuration_changed:false});
}
