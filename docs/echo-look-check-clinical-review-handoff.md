# Echo look-check: 7 Dec clinical review handoff

This implements the reviewed look-check changes in the live Echo flow. Step 2 already records relationship, presence, sex and age before the look-check. A positive danger answer opens refer-now immediately; the referral is in motion before classification questions appear.

## Signs and routing

| ID | Present or absent | Danger answer | Route |
| --- | --- | --- | --- |
| L3a | Present: unexplained bleeding; absent: unexplained bleeding question | Tick / Yes | Acute refer-now, blood-contact IPC, E5–E8 plus E8a and E8b |
| L3b | Present only: explained bleeding | Tick | Acute refer-now, gloves IPC, no bleeding classification set |
| L2_CONSCIOUS | Absent: is the patient conscious? | No | L2 Acute refer-now |
| L1_CONVULSING | Absent: is the patient convulsing? | Yes | L1 Acute refer-now |

Absent `Don't know` answers never become danger signs by themselves, but the case cannot end as Routine. The present L2 label uses “Not conscious or hard to wake”; the old words “confused” and “sleepy” are not shown in this section.

The priority order is `L7, L3a, L1, L2, L5, L4, L6, L3b, L8`. If both bleeding codes are recorded, L3a wins. The current present screen opens refer-now as soon as one sign is tapped, so it does not ask the vendor to select a second sign before referral.

## Bleeding classification and surveillance

The clinical review called the new site and contact questions E9/E10, but those IDs already identify neurological emergency questions in the existing specification. This implementation uses `E8a` for bleeding site (multiple selections: eyes, nose, mouth, vagina, ears, wound) and `E8b` for similar-illness contact (Yes / No / Don't know). The answers join the existing encounter answer store.

L3a maps to `LOOK_CHECK_BLEEDING`, which may classify into the existing haemorrhagic-fever pattern after E5–E8. L3b maps to `LOOK_CHECK_EXPLAINED_BLEEDING` and always produces `EXPLAINED_BLEEDING_DANGER_SIGN`, never that outbreak pattern. The backend rule table remains unchanged and must use only L3a as the unexplained-bleeding surveillance signal.

New bleeding helper examples, E8a/E8b prompts and site labels have marked Hausa placeholders for language review. Clinical and Hausa sign-off remains with the ECHO project lead and Dr Amatullah.
