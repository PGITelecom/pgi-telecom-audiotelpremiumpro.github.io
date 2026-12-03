import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {summarizeLocalDirectSvaReport} from "../assets/direct-sva-local-management-review.js";
import {prepareDirectSvaManagementReview} from "../backend/src/direct-sva-launch-review.mjs";
const fixture=()=>prepareDirectSvaManagementReview({business_unit:"direct_sva",currency:"EUR",basis:"HT",as_of:"2026-12-03",scenarios:[{id:"synthetic",connected_minutes:1000,activations:0,deactivations:0,portabilities:0}],policy:{min_margin_micro_eur_per_min:100000,max_settlement_days:60,min_availability_bps:9900,require_no_fixed_fees:true,require_no_exclusivity:true},offers:[]});
test("local cockpit summarizes actual report format without exposing source rows or authorizing action",()=>{
 const r=fixture(),summary=summarizeLocalDirectSvaReport(r);
 assert.equal(summary.date,"2026-12-03");assert.equal(summary.offers,0);assert.equal(summary.internal,"N/D");assert.equal(summary.stressFunding,"N/D");
 assert.equal(Object.keys(summary).length,8);
});
test("local cockpit rejects altered locks, inconsistent counts and wrong report dates",()=>{
 const r=fixture();
 assert.throws(()=>summarizeLocalDirectSvaReport({...r,activation_authorized:true}),/INVALID/);
 assert.throws(()=>summarizeLocalDirectSvaReport({...r,commercial:{...r.commercial,as_of:"2026-02-31"}}),/INVALID/);
 assert.throws(()=>summarizeLocalDirectSvaReport({...r,regulatory:{...r.regulatory,evidence_verified:999}}),/INVALID/);
 assert.throws(()=>summarizeLocalDirectSvaReport({...r,operating_controls:{...r.operating_controls,execution_authorized:true}}),/INVALID/);
});
test("local viewer is wired only into existing security tab and contains no transport or persistent storage",()=>{
 const js=fs.readFileSync("assets/direct-sva-local-management-review.js","utf8");
 const cockpit=fs.readFileSync("assets/direct-sva-cockpit.js","utf8");
 const build=fs.readFileSync("scripts/build-static.mjs","utf8");
 assert.doesNotMatch(js,/\bfetch\s*\(|localStorage|sessionStorage|innerHTML|XMLHttpRequest|sendBeacon/);
 assert.match(cockpit,/if\(tab==="access"\).*mountLocalDirectSvaReport/);
 assert.match(build,/assets\/direct-sva-local-management-review\.js/);
});
