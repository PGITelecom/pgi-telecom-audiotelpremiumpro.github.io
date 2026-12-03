import test from "node:test";
import assert from "node:assert/strict";
import {renderDirectSvaLaunchReport} from "../scripts/direct-sva-launch-dashboard.mjs";
import {compareDirectSvaOffers,prepareDirectSvaLaunchReview,prepareDirectSvaManagementReview} from "../backend/src/direct-sva-launch-review.mjs";
import {DIRECT_SVA_OPERATOR_GATES} from "../backend/src/direct-sva-operator-readiness.mjs";

const proof={verified:true,reference:"synthetic-document",document_sha256:"a".repeat(64),checked_on:"2026-11-01",valid_until:"2027-01-01"};
const keys=["number_rights","collection_contract","national_reach","sip_cdr_acceptance","portability","payment_compliance","security_sla","settlement_reconciliation","commercial_terms"];
function offer(id,overrides={}){
 return {id,evidence:Object.fromEntries(keys.map(k=>[k,{...proof}])),rate_basis:"connected_minute_normalized",fee_basis:"incremental_no_double_count",
 gross_receipt_micro_eur_per_min:800000,publisher_micro_eur_per_min:400000,upstream_deduction_micro_eur_per_min:50000,technical_micro_eur_per_min:25000,psp_micro_eur_per_min:25000,other_variable_micro_eur_per_min:0,
 fixed_monthly_micro_eur:0,minimum_monthly_increment_micro_eur:0,activation_micro_eur_per_number:0,deactivation_micro_eur_per_number:0,portability_micro_eur_per_number:0,other_monthly_micro_eur:0,
 settlement_days:30,availability_bps:9990,exclusive:false,...overrides};
}
function input(offers,overrides={}){return {business_unit:"direct_sva",currency:"EUR",basis:"HT",as_of:"2026-12-03",
 scenarios:[{id:"low",connected_minutes:1000,activations:2,deactivations:1,portabilities:2},{id:"high",connected_minutes:10000,activations:2,deactivations:1,portabilities:2}],
 policy:{min_margin_micro_eur_per_min:100000,max_settlement_days:60,min_availability_bps:9900,require_no_fixed_fees:true,require_no_exclusivity:true},offers,...overrides};}
test("supplier ranking uses worst scenario contribution and preserves all prohibitions",()=>{
 const r=compareDirectSvaOffers(input([offer("A"),offer("B",{other_monthly_micro_eur:100000000})]));
 assert.deepEqual(r.review_candidates,["A","B"]);
 assert.equal(r.offers[0].worst_margin_micro_eur_per_min,300000);
 assert.equal(r.offers[1].worst_margin_micro_eur_per_min,200000);
 assert.equal(r.offers[0].scenarios[0].contribution_micro_eur,300000000);
 assert.equal(r.selection_authorized,false);assert.equal(r.activation_authorized,false);assert.equal(r.payout_authorized,false);
});
test("missing prices or proof never become zero or a qualified offer",()=>{
 const a=offer("A",{technical_micro_eur_per_min:undefined});
 const b=offer("B");delete b.evidence.payment_compliance;
 const c=offer("C");c.evidence.number_rights={...proof,valid_until:"2026-12-02"};
 const d=offer("D",{rate_basis:"provider_billed_minute"});
 const r=compareDirectSvaOffers(input([a,b,c,d]));
 assert.deepEqual(r.review_candidates,[]);
 for(const x of r.offers){assert.equal(x.status,"incomplete");assert.equal(x.rank,null);assert.deepEqual(x.scenarios,[]);}
});
test("mandatory commercial constraints override profitable offers",()=>{
 const r=compareDirectSvaOffers(input([offer("A",{activation_micro_eur_per_number:1}),offer("B",{exclusive:true}),offer("C",{settlement_days:61}),offer("D",{availability_bps:9800}),offer("E",{publisher_micro_eur_per_min:690001})]));
 assert.deepEqual(r.review_candidates,[]);assert.ok(r.offers.every(x=>x.status==="blocked"));
 assert.ok(r.offers[4].blocks.includes("margin_floor"));
});
test("low traffic exposes costs and all-in loss; exact threshold comparison",()=>{
 const a=offer("A",{portability_micro_eur_per_number:100000000,other_monthly_micro_eur:200000000});
 const r=compareDirectSvaOffers(input([a]));
 assert.equal(r.offers[0].scenarios[0].contribution_micro_eur,-100000000);
 assert.equal(r.offers[0].scenarios[0].margin_micro_eur_per_min,-100000);
 assert.equal(r.offers[0].rank,null);
});
test("invalid inputs and overflow fail instead of generating fictional figures",()=>{
 assert.throws(()=>compareDirectSvaOffers(input([offer("A"),offer("A")])),/DUPLICATE/);
 assert.throws(()=>compareDirectSvaOffers(input([],{as_of:"2026-02-31"})),/INVALID_AS_OF/);
 assert.throws(()=>compareDirectSvaOffers(input([offer("A",{gross_receipt_micro_eur_per_min:1000000000000})],{scenarios:[{id:"overflow",connected_minutes:1000000000,activations:0,deactivations:0,portabilities:0}]})),/OVERFLOW/);
});
test("readiness reuses existing regulatory gates and cannot activate any real operation",()=>{
 const incomplete=prepareDirectSvaLaunchReview(input([offer("A")]));
 assert.equal(incomplete.eligible_for_independent_review,false);
 const operator_evidence=Object.fromEntries(DIRECT_SVA_OPERATOR_GATES.map(g=>[g.key,{status:"verified",issuer:g.issuer,reference:"synthetic-evidence",verified_at:"2026-11-01T10:00:00Z",expires_at:"2027-01-01T10:00:00Z"}]));
 const ready=prepareDirectSvaLaunchReview(input([offer("A")],{operator_evidence}));
 assert.equal(ready.eligible_for_independent_review,true);
 for(const k of ["activation_authorized","production_configuration_changed","number_allocation_authorized","payout_authorized","automatic_provisioning_enabled"])assert.equal(ready[k],false);
});

test("offline report escapes supplier labels and states commercial locks",()=>{
 const report=prepareDirectSvaLaunchReview(input([offer("<script>alert(1)</script>")]));
 const html=renderDirectSvaLaunchReport(report);
 assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
 assert.ok(!html.includes("<script>"));
 assert.ok(html.includes("Activation, affectation et reversements non autorisés"));
 assert.ok(html.includes("Content-Security-Policy"));
});

test("management report includes optional liquidity and explicitly missing call evidence",()=>{
 const data=input([offer("A")],{liquidity:{business_unit:"direct_sva",currency:"EUR",as_of:"2026-12-03",balance_reference:"synthetic-balance",opening_own_cash_minor:10000,opening_third_party_cash_minor:0,minimum_own_reserve_minor:5000,stress_delay_days:14,stress_own_receipt_bps:8000,events:[]}});
 const report=prepareDirectSvaManagementReview(data);
 assert.deepEqual(report.operating_controls.missing,["cdr_review"]);
 assert.equal(report.operating_controls.liquidity.base.weeks.length,13);
 assert.equal(report.operating_controls.execution_authorized,false);
 const html=renderDirectSvaLaunchReport(report);
 assert.ok(html.includes("Trésorerie à 13 semaines"));
 assert.ok(html.includes("Aucun relevé opérateur réel fourni"));
 assert.ok(html.includes("Semaine"));
 assert.throws(()=>prepareDirectSvaManagementReview({...data,liquidity:{...data.liquidity,as_of:"2026-12-04"}}),/LIQUIDITY_DATE_MISMATCH/);
});

test("management review integrates private internal controls without authorizing launch",()=>{
 const data=input([offer("A")],{internal_assurance:{business_unit:"direct_sva",as_of:"2026-12-03",policy:{max_evidence_age_days:30,warn_usage_bps:8000,critical_usage_bps:9500}}});
 const report=prepareDirectSvaManagementReview(data);
 assert.equal(report.internal_assurance.required_count,10);
 assert.equal(report.internal_assurance.documented_count,0);
 assert.equal(report.internal_assurance.external_message_authorized,false);
 assert.equal(report.activation_authorized,false);
 const html=renderDirectSvaLaunchReport(report);
 assert.ok(html.includes("Contrôles internes et fournisseurs"));
 assert.ok(html.includes("Quotas et budgets"));
 assert.ok(html.includes("Aucune relance ni intervention externe automatique"));
 assert.throws(()=>prepareDirectSvaManagementReview({...data,internal_assurance:{...data.internal_assurance,as_of:"2026-12-04"}}),/ASSURANCE_DATE_MISMATCH/);
});
