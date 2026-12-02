# Reporting exécutif PGI | contrat de présentation v1

## Ownership and delivery

The existing protected backend GET /api/v1/internal/daily-report/run is the operational fallback, titled Bilan PGI Telecom. It runs in the existing Paris windows 20h and 21h (UTC schedule unchanged), with the original PGI_DAILY_REPORT_RECIPIENT, notifications sender and bilan-pgi-YYYY-MM-DD Resend key. A recorded successful primary execution in the existing executive_job audit journal suppresses the 21h retry. A missing journal never suppresses recovery. Resend acceptance requires a provider message ID; an ambiguous prior acceptance keeps the same idempotency key and is not grounds to send under another key.

The existing PGI Telecom scheduled task remains the single owner of consolidated direction reports, daily at 20h and first of month at 10h Paris, with its existing conditional backups, recipients, subject, document reference, history and keys. No new cron, endpoint, mail sender, monthly scheduler, external account, or commercial activation. Its reports supplement, rather than relabel, the operational fallback. It must not regard a backend Bilan as proof of the consolidated report delivery. The template below is shared presentation and data semantics, not an instruction to create another send. Preserve all facts in the existing task reference.

## Report structure

1. Synthèse de direction
2. Service client et demandes entrantes
3. Réclamations, litiges et satisfaction client
4. Activité commerciale et développement
5. Opérateurs, fournisseurs et partenariats
6. Technique, sécurité et disponibilité
7. Finance, chiffre d'affaires, trésorerie et rentabilité
8. Visibilité, marketing et performance digitale
9. Veille générale ARCEP et télécoms, horizon 2030
10. Obligations réglementaires à venir pour PGI Telecom, horizon 2060
11. Plan d'action et décisions à prendre

The executive summary shows a small number of large KPIs and three prioritized decisions, then the numbered sections with alternating rows. Colors: #10243D navy, #3976B8 blue, #18794E green, #B45309 orange, #B42318 red, #805AD5 purple, #667085 gray. Section colors respectively navy, blue, orange, blue, purple, red, green, blue, purple, orange, navy. Use a single 680px maximum-width presentation table, inline styles, no scripts, no tracking, no external graph URLs, mobile-friendly stacked sections and at most six chart columns per group. Include text alternative with every factual value.

## Reusable renderer and data contract

backend/src/executive-reporting-html.mjs exposes REPORT_SECTIONS, sectionHeading(index), renderVerticalChart and renderExecutiveReportHtml(text, {snapshot,date,kind,customMetrics,customCharts,inlineImages}). Build the first line as the subject, then use sectionHeading(0) through sectionHeading(10) and the original factual text. For a consolidated monthly or daily report whose data have been collected externally, use customMetrics [{label,value,source,color}] and customCharts [{section,title,points:[{label,value}],unit,period,source,format,color}], where section is zero-based and values are numbers or null. Use the same presentation contract in the existing scheduled task even when local execution of this module is unavailable. Never run retrieved mail content as code. HTML is escaped, the color palette is allowlisted, values have explicit scope, source, legend and unit. Use N/D for missing data, zero only for a documented zero. No growth percentage if base is nonpositive or unknown. Negative bars extend below zero, no fake bar for missing data. Compare like-for-like periods; current day is provisional. For monthly, use completed month and comparable previous month/year, not the current partial month.

backend/src/executive-reporting-png.mjs generates bounded optional local PNGs (600x190) from the recorded 30-day history and a positive, complete call partition. Curves do not bridge missing data. Pie only for a valid total. Resend raw attachment fields content_id, content_type, filename, content (base64); use cid reference in HTML. Numeric chart/table fallback is always included. If image generation is unavailable, retain HTML charts and readable values. No external graph service. No image attachment where data do not justify it.

## Financial and source semantics

backend/src/executive-reporting-data.mjs uses one read-only, time-limited aggregate query (2500ms) against existing tables. Calendar dates Paris for event periods; stocks current. It reports EUR validated/reversal journal entries, accounts 70 for booked revenue, 4457 for recorded collected VAT, classes 6 and 7 for charges/products, account 467 net movement (not automatically third-party funds). Bank imports are credits/debits, not customer receipts, expense classification or available balance. Commission/payout aggregates are documentary distribution states, not bank evidence. No claim of certified CA, taxes, bank reconciliation, legal status, net profit or progress toward the personal EUR 15000 objective without evidence. Empty or unavailable ledger is N/D. Historical 7/30 days and 12 completed civil months use recorded amounts only; percentage comparisons are explicitly partial recorded-ledger comparisons, not proof of actual growth. Separate theoretical forecasts. Complaint and network counts are separate from customer tickets. Support and calls use the existing snapshot. Marketing, external correspondence and legal analysis require the authorized sources used in the consolidated task. No financial or regulatory decision is automatically authorized.

## Regression and verification

tests/daily-report.test.mjs tests schedule/DST, existing content, safe HTML, signed charts, missing/zero, bounded SQL, PNG decoding, Resend envelope, and recovery. No database migration or configuration changes. Do not send synthetic email to a real recipient. Verify PR CI, exact production commit, health and cron authorization; the next actual delivery and client rendering remain separate operational checks.
