# AIR-912 Echo integration QA and handoff

Status: **deployed journey and responsive matrix verified; release follow-up open**. Figma is excluded by the project owner's instruction. The deployed code checked was `afdc4d7`. On 14 December 2026, AIR-912 was in UAT and had zero comments, so clinical approval by Dr Amatullah and the ECHO project lead was not recorded.

## Journey outcome checks

The written patient journeys are the outcome source of truth; the visual journey prototype controls omitted questions. On 14 December 2026, an automated browser walkthrough replayed all twelve journeys and N1-N5 on the deployed prototype at **360, 430, 768 and 1024px: 68/68 path-width combinations reached their expected visible outcome**. Every run checked the screen sequence, required answers, result text, horizontal overflow and visible button dimensions. One transient browser navigation timeout on J12 at 360px passed on retry. On 15 December, Journey 11 result copy was revised to name vendor judgement and show “No pattern matched” above “Signs that need a clinic check”; its Acute unclassified routing code remains unchanged. A row marked pass means the stated result or referral screen was observed. It does not imply every referral completion and saved record was exercised.

| Path | Observed result | Status |
| --- | --- | --- |
| J1 | Yellow eyes → immediate Acute referral → yellow-fever pattern | Pass |
| J2 | Absent, unexplained bleeding → immediate Acute referral → bleeding set and Lassa/VHF pattern | Pass |
| J3 | Short fever, all negative → Routine, no referral | Pass |
| J4 | Male rash → Urgent measles result; C5 omitted | Pass |
| J5 | Pregnant female rash → Acute measles result; C4/C5 omitted on this path | Pass |
| J6 | Absent, uncertain danger answers → Urgent unclassified | Pass |
| J7 | Fever with A7 Yes → B1-B4 bridge → Urgent cholera | Pass |
| J8 | Child with prolonged cough → Routine TB referral for testing | Pass |
| J9 | Sudden weak limb → Urgent AFP referral and notification | Pass |
| J10 | Fever plus diarrhoea → Acute cholera with severe dehydration; typhoid category retained | Pass |
| J11 | Vendor judgement → Acute unclassified after routed fever questions | Pass |
| J12 | Prolonged cough → Routine TB referral; No + vendor-disagreed reason saved alongside recommendation | Pass through Record saved on deployed build |
| N1 | Present, unexplained bleeding → immediate Acute, blood-contact IPC, E5-E8 plus site and contact questions | Pass on deployed build |
| N2 | Present, explained bleeding only → immediate Acute, gloves IPC, no bleeding set | Pass on deployed build |
| N3 | Absent child, conscious No → immediate Acute, bring patient in; demographics captured first | Pass on deployed build; saved payload not inspected |
| N4 | F5 wound → Routine, no referral, TT first in Do now; Record saved shows wound and TT advised | Pass on deployed build |
| N5 | Myself, no danger → presence skipped; consent-only Step 4 with adult wording | Pass in preceding live walkthrough |

## Responsive and language checks

- At 360, 430, 768 and 1024px, every visited request, details, look-check, consent, complaint, question, refer-now and result screen had no document-level horizontal overflow and no visible button below 44px in either dimension. N4 Record saved was also checked at all four widths. The rendered body font was Google Sans.
- Two anonymous QA encounters were saved in the deployed prototype during this check: a Routine wound/TT record and a Routine TB referral override with the reason “Vendor disagreed with the recommendation”. The UI marked both as counted for surveillance; exclude them from any clinical reporting if the prototype writes to the live reporting store.
- The rendered Set F fieldset order after F2/F4 No was F2, F4, F5, F6. An accessibility-tree diff assigned F5 a later element number when it appeared, but the actual document order is correct.
- The four-width matrix is a browser-driven UI check. Final referral completion was separately walked for Journey 12; other referral-outcome combinations are covered by component tests but were not all saved live.
- Active Echo component/reference strings were searched for the retired phrases. No active Echo screen contains the exact retired phrases in AIR-912 AC3. A separate legacy `syndrome-questions.ts` file still contains “confused”; it is used by `StepQuestions`, not the current Echo encounter page, and should be reviewed if that legacy path is reintroduced.
- New strings use Hausa copy or marked placeholders. Final Hausa copy remains outside these prototype tickets.

## Defect found and local fix

On the deployed N3 path, an Under 5 child was asked E12, whose wording explicitly limits it to infants under 1. `StepEmergency` now receives the Step 2 age band and filters E12 for older patients. The focused regression test covers Under 5 and Under 1. This fix is local until it is pushed and deployed; N3 must be rechecked on Vercel afterward.

## Verification and handoff

- 144 Vitest tests pass; `tsc --noEmit`, ESLint on changed TypeScript files, and `git diff --check` pass.
- A fresh production build could not complete in this restricted environment: Turbopack could not bind its process and webpack could not reach `fonts.googleapis.com`. The previously deployed build was successful before the E12 fix.
- AIR-908 outputs: relationship, presence, sex, age band and pregnancy status are captured before look-check. A danger-sign encounter must persist those demographics even when the vendor stops at refer-now.
- AIR-909 outputs: L3a unexplained bleeding is the haemorrhagic-fever signal; L3b explained bleeding stays a danger referral without that signal. E8a stores multiple bleeding sites; E8b stores contact. Referral priority remains L7, L3a, L1/L2, L5, L4, L6, L3b, L8.
- AIR-910 outputs: A6 and D4 keep their answer keys and result mapping; F6 stores `CLUSTER_REPORTED` for surveillance without changing advice.
- AIR-911 outputs: F5 wound maps to Routine `wound` with `tt_advised`; a higher-tier referral wins while TT advice remains visible. The backend rule-table owner must implement these output mappings.

AIR-912 should remain open until the E12 fix is deployed and N3's post-referral questions are rechecked, and Dr Amatullah and the ECHO project lead approve it in ticket comments. Their approval cannot be inferred from passing code tests.
