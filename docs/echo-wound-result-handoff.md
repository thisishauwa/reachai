# Echo wound result handoff

This prototype change handles Set F's `OTHER_MAIN_PROBLEM = injury_or_wound` answer in the live Echo result and Record saved screens.

- With no higher-tier match, the client result is `WOUND_ROUTINE`: category “Signs consistent with a wound”, Routine severity, no referral, and TT advice under Do now. Record saved displays category “wound” and “TT advised”.
- With an animal-bite or fever match, the existing higher tier and referral take priority. The TT line still appears first under Do now when the F5 wound answer was recorded, including if F5 later becomes hidden.
- For an absent patient, the TT line says “When the patient comes in, give a tetanus toxoid (TT) vaccine”.
- Other F5 answers do not show TT advice. Rash and cough rules are unchanged.

The client stores the F5 answer in encounter answers and the triage outcome's evaluated inputs. It also saves `tt_advised: true` in the triage ruleset snapshot for wound answers, including higher-tier results. The backend rule-table owner must map the wound answer to a Routine `wound` category with an explicit TT advice flag. Stock, pricing and final dispensing content remain outside this change. New Hausa copy has marked placeholders pending clinical language review.

Clinical copy review should reconcile the TT exception with any existing higher-tier “Do not give an injection” instruction before final dispensing guidance is approved.
