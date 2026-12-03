// Direct SVA documentary decision support only; no database, network or payment writes.
import {analyzeDirectSvaSettlement} from "./direct-sva-reconciliation.mjs";
const DAY=86400000, MAX=1000000000000;
const int=v=>Number.isSafeInteger(v)&&v>=0&&v<=MAX;
const ref=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:/-]{1,159}$/.test(v);
function fail(code){throw new TypeError("DSVA_CONTROL_"+code);}
function date(v){if(typeof v!=="string"||!/^20\d\d-\d\d-\d\d$/.test(v))fail("DATE");const t=Date.parse(v+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==v)fail("DATE");return t;}
const iso=t=>new Date(t).toISOString().slice(0,10);
function amount(v){if(!int(v))fail("AMOUNT");return BigInt(v);}
function safe(v){if(v>BigInt(Number.MAX_SAFE_INTEGER)||v< -BigInt(Number.MAX_SAFE_INTEGER))fail("OVERFLOW");return Number(v);}
function scope(input){if(input?.business_unit!=="direct_sva"||input.currency!=="EUR")fail("SCOPE");}
const locked=Object.freeze({production_configuration_changed:false,activation_authorized:false,payout_authorized:false,accounting_post_authorized:false});
/** 13 weeks, actual cash basis, EUR cents. Third-party balances are never spendable by PGI. */
export function forecastDirectSvaLiquidity(input={}){
 scope(input);const at=date(input.as_of),end=at+91*DAY;
 const own=amount(input.opening_own_cash_minor),third=amount(input.opening_third_party_cash_minor),floor=amount(input.minimum_own_reserve_minor);
 if(!ref(input.balance_reference)||!Array.isArray(input.events)||input.events.length>10000||!Number.isInteger(input.stress_delay_days)||input.stress_delay_days<0||input.stress_delay_days>90||!Number.isInteger(input.stress_own_receipt_bps)||input.stress_own_receipt_bps<0||input.stress_own_receipt_bps>10000)fail("INPUT");
 const seen=new Set(),events=input.events.map(e=>{
  if(!ref(e?.id)||seen.has(e.id)||!ref(e.evidence_reference)||!["own","third_party"].includes(e.bucket)||!["in","out"].includes(e.direction)||!["contractual","estimate"].includes(e.basis))fail("EVENT");
  seen.add(e.id);const due=date(e.due_on);if(due<at)fail("PAST_DUE_REQUIRES_EXPLICIT_REVIEW");return {...e,due,value:amount(e.amount_minor)};
 });
 function scenario(stress){
  let ownBalance=own,thirdBalance=third,minOwn=own,minThird=third,ownBreach=own<floor?iso(at):null,thirdBreach=null;
  const weeks=[],days=new Map();let deferred=0n;
  for(const e of events){
   const due=e.due+(stress&&e.direction==="in"?input.stress_delay_days*DAY:0);
   const v=stress&&e.bucket==="own"&&e.direction==="in"?e.value*BigInt(input.stress_own_receipt_bps)/10000n:e.value;
   if(due>=end){if(e.bucket==="own"&&e.direction==="in")deferred+=v;continue;}
   const d=days.get(due)||{ownIn:0n,ownOut:0n,thirdIn:0n,thirdOut:0n};
   const k=(e.bucket==="own"?"own":"third")+(e.direction==="in"?"In":"Out");d[k]+=v;days.set(due,d);
  }
  for(let w=0;w<13;w++){
   const sums={ownIn:0n,ownOut:0n,thirdIn:0n,thirdOut:0n};let intraWeekOwnMin=ownBalance,intraWeekThirdMin=thirdBalance;
   for(let d=0;d<7;d++){
    const t=at+(w*7+d)*DAY,x=days.get(t);if(!x)continue;
    for(const k of Object.keys(sums))sums[k]+=x[k];
    // Conservatively place same-day outflows before receipts; no intraday funding assumption.
    ownBalance-=x.ownOut;thirdBalance-=x.thirdOut;
    if(ownBalance<intraWeekOwnMin)intraWeekOwnMin=ownBalance;
    if(thirdBalance<intraWeekThirdMin)intraWeekThirdMin=thirdBalance;
    if(ownBalance<floor&&ownBreach===null)ownBreach=iso(t);
    if(thirdBalance<0n&&thirdBreach===null)thirdBreach=iso(t);
    ownBalance+=x.ownIn;thirdBalance+=x.thirdIn;
   }
   if(intraWeekOwnMin<minOwn)minOwn=intraWeekOwnMin;if(intraWeekThirdMin<minThird)minThird=intraWeekThirdMin;
   weeks.push({week:w+1,from:iso(at+w*7*DAY),through:iso(at+(w*7+6)*DAY),own_receipts_minor:safe(sums.ownIn),own_outflows_minor:safe(sums.ownOut),own_closing_minor:safe(ownBalance),own_low_minor:safe(intraWeekOwnMin),third_party_closing_minor:safe(thirdBalance),third_party_low_minor:safe(intraWeekThirdMin)});
  }
  return {weeks,minimum_own_cash_minor:safe(minOwn),additional_own_funding_minor:safe(minOwn<floor?floor-minOwn:0n),first_own_reserve_breach:ownBreach,first_third_party_shortfall:thirdBreach,third_party_shortfall_minor:safe(minThird<0n?-minThird:0n),own_receipts_outside_horizon_minor:safe(deferred)};
 }
 return {kind:"13_week_cash_scenarios_not_actual_bank_balance",as_of:input.as_of,estimate_events:events.filter(e=>e.basis==="estimate").length,coverage_claimed:input.complete_cash_schedule_claimed===true,base:scenario(false),stress:scenario(true),third_party_spendable_by_pgi:false,forecast_guaranteed:false,...locked};
}
/** Reuse the canonical direct SVA settlement validator, then compare independently supplied CDR sets.
    Results are documentary discrepancies, not verified claims or fraud determinations. */
export function compareDirectSvaCdrEvidence(input={}){
 scope(input);if(!ref(input.expected_source_reference)||!ref(input.reported_source_reference)||input.expected_source_reference===input.reported_source_reference)fail("DISTINCT_SOURCES");
 const expected=analyzeDirectSvaSettlement(input.expected),reported=analyzeDirectSvaSettlement(input.reported);
 if(expected.operator_reference!==reported.operator_reference||expected.period!==reported.period)fail("NONCOMPARABLE_SCOPE");
 if(!expected.balanced||!reported.balanced)return {status:"invalid_source_rows",expected_issues:expected.issues,reported_issues:reported.issues,possible_shortfall_minor:null,possible_overage_minor:null,source_authenticated:false,...locked};
 const index=rows=>new Map(rows.map(r=>[r.cdr_reference.trim(),r]));
 const e=index(input.expected.rows),r=index(input.reported.rows),ids=[...new Set([...e.keys(),...r.keys()])].sort();
 let short=0n,over=0n;const issues=[];
 for(const id of ids){
  const a=e.get(id),b=r.get(id);
  if(a&&b&&a.called_number!==b.called_number){issues.push({cdr_reference:id,code:"NUMBER_MISMATCH",amount_comparable:false});continue;}
  const delta=BigInt(b?.upstream_net_minor??0)-BigInt(a?.upstream_net_minor??0);
  if(delta<0n)short-=delta;if(delta>0n)over+=delta;
  if(!a||!b||delta!==0n||a.billable_seconds!==b.billable_seconds||a.pgi_margin_minor!==b.pgi_margin_minor||a.publisher_due_minor!==b.publisher_due_minor)
   issues.push({cdr_reference:id,code:!a?"UNEXPECTED_CDR":!b?"MISSING_CDR":"CDR_DIFFERENCE",delta_upstream_minor:safe(delta),delta_pgi_minor:(b?.pgi_margin_minor??0)-(a?.pgi_margin_minor??0),delta_publisher_minor:(b?.publisher_due_minor??0)-(a?.publisher_due_minor??0),delta_billable_seconds:(b?.billable_seconds??0)-(a?.billable_seconds??0),amount_comparable:true});
 }
 return {status:issues.length?"documentary_review_required":"no_difference_in_supplied_rows",coverage_claimed:input.complete_same_scope_claimed===true,expected_count:e.size,reported_count:r.size,possible_shortfall_minor:safe(short),possible_overage_minor:safe(over),noncomparable_count:issues.filter(x=>!x.amount_comparable).length,issues,source_authenticated:false,claim_verified:false,fraud_confirmed:false,...locked};
}
