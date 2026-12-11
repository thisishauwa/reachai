# Echo question-set clinical review handoff

The 7 Dec 2026 review changed only A6 and D4 wording and added F6 in the live Echo question sets. Complaint labels and sets B, C and E are unchanged.

| ID | Stored answer key | Change |
| --- | --- | --- |
| A6 | `YELLOW_FEVER_EXPOSURE` | “Severe generalized body pain” replaces the old pain wording. Yes/No options and existing result mapping remain unchanged. |
| D4 | `NON_BLANCHING_SPOTS` | Asks “Purple or dark spots on the body?” with no glass instruction. Yes/No options and existing result mapping remain unchanged. |
| F6 | `CLUSTER_REPORTED` | Asks about sudden deaths or illness nearby, with Yes/No/Don't know. Always appears after F5 when F5 applies, and after the fever bridge when F4 opens it. |

F6 is saved with the encounter answers; `CLUSTER_REPORTED: "yes"` identifies a reported cluster for surveillance. It does not change the current referral or result advice. The backend owner must add this answer key to the surveillance output and confirm the unchanged A6 rule mapping. Clinical and Hausa copy still require review by the ECHO project lead and Dr Amatullah.
