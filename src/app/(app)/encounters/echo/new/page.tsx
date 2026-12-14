"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/session/session-context";
import { createClient } from "@/lib/supabase/client";
import { syncController } from "@/lib/offline/sync";
import { db } from "@/lib/offline/db";
import {
  generateEncounterCode,
  generateSessionCode,
  generatePatientCode,
  generateReferralCode,
} from "@/lib/reference/codes";
import { REFERRAL_FACILITIES } from "@/lib/reference/referral-facilities";
import { useActiveConsentText } from "@/lib/queries/reference";
import { EncounterHeader } from "@/components/echo/encounter-header";
import { StepRequest, type RequestData } from "@/components/echo/step-request";
import {
  StepPresenceAge,
  type PresenceAgeData,
} from "@/components/echo/step-presence-age";
import {
  StepDetailsConsent,
  type DetailsConsentResult,
  type PatientRelationship,
} from "@/components/echo/step-details-consent";
import {
  StepLookCheck,
  type LookCheckResult,
} from "@/components/echo/step-look-check";
import { StepEmergency } from "@/components/echo/step-emergency";
import { StepComplaintArea } from "@/components/echo/step-complaint-area";
import { StepComplaintQuestions } from "@/components/echo/step-complaint-questions";
import { StepTriage } from "@/components/echo/step-triage";
import {
  StepReferral,
  type ReferralOutcome,
} from "@/components/echo/step-referral";
import { EncounterCompletedModal } from "@/components/echo/encounter-completed-modal";
import { useZeroReport } from "@/lib/session/use-zero-report";
import type {
  PrivacyMode,
  TriageSeverity,
} from "@/lib/supabase/database.types";
import type { PatientPresence } from "@/lib/reference/request-options";
import type {
  ComplaintAnswer,
  ComplaintAreaCode,
} from "@/lib/reference/complaint-questions";
import { complaintAreaForL8Answers } from "@/lib/reference/look-check";
import { useDestinationFacilities } from "@/lib/queries/referrals";
import { resultRecommendation } from "@/lib/reference/referral-guidance";
import {
  documentedDangerSignComplaintArea,
  nextStepAfterComplaint,
  nextStepAfterDetails,
  requestLogPayload,
} from "@/lib/logic/written-journey-flow";

// Flow order from the 7 Dec clinical review:
// request → relationship + presence + demographics → look-check
//   ├── (danger sign) → refer-now + classifying questions → consent → triage
//   └── (no danger sign) → consent → complaint area → A-F set → triage/result
// L8 is the exception: E25-E27 can open the matching A-C set after consent while
// the severity remains Acute.
//
// Request logging and demographics are captured before look-check. Presence
// selects the present or caregiver question wording, not a severity outcome.
// Demographics are saved before the look-check so refer-now records remain useful
// for surveillance even when the vendor stops before consent.
type EchoStep =
  | "request"
  | "presence_age"
  | "syndrome"
  | "emergency"
  | "consent"
  | "complaint"
  | "complaint_questions"
  | "triage"
  | "referral"
  | "complete";

interface EchoEncounterState {
  step: EchoStep;
  encounterId: string | null;
  patientId: string | null;
  patientName: string | null;
  privacyMode: PrivacyMode;
  sessionCode: string | null;
  consentId: string | null;
  locale: "en" | "ha";
  signatureMethod?: "type" | "draw";
  signatureText?: string;
  /** Step 1 — surveillance-only, never routes anything downstream */
  requestType: string | null;
  /** Step 2 — relationship, presence and demographics */
  presence: PatientPresence | null;
  ageBand: string;
  sex: "female" | "male" | "other_not_stated";
  pregnancyStatus: "pregnant" | "not_pregnant" | "not_sure" | null;
  isMinor: boolean;
  /** Selected danger sign codes */
  dangerSignCodes: string[];
  /** Highest-priority Step 3 danger sign (AIR-827 replacement). */
  primaryDangerSignCode: string | null;
  /** True when the patient was absent and answers came from a caregiver. */
  caregiverReported: boolean;
  /** At least one caregiver look-check answer was Don't know. */
  lookCheckUncertain: boolean;
  patientRelationship: PatientRelationship | null;
  complaintArea: ComplaintAreaCode | null;
  complaintAnswers: Record<string, ComplaintAnswer>;
  /** Selected general / normal symptom codes */
  generalSymptomCodes: string[];
  /** Combined symptom codes */
  symptomCodes: string[];
  /** Derived IDSR syndrome IDs (sent to backend) */
  syndromeIds: string[];
  syndromeLabels: string[];
  questionSetId: string | null;
  answers: Record<string, unknown>;
  triageOutcomeId: string | null;
  triageSeverity: TriageSeverity | null;
  triageConditionCode: string | null;
  triageConditionLabel: string | null;
  triageGuidanceEn: string | null;
  triageIpcGuidanceEn: string | null;
  referralRequired: boolean;
  referralCode: string | null;
  referralOutcome: ReferralOutcome | null;
  referralOutcomeReason: string | null;
  referralDestinationName: string | null;
}

const INITIAL_STATE: EchoEncounterState = {
  step: "request",
  encounterId: null,
  patientId: null,
  patientName: null,
  privacyMode: "anonymous",
  sessionCode: null,
  consentId: null,
  locale: "en",
  requestType: null,
  presence: null,
  ageBand: "",
  sex: "other_not_stated",
  pregnancyStatus: null,
  isMinor: false,
  dangerSignCodes: [],
  primaryDangerSignCode: null,
  caregiverReported: false,
  lookCheckUncertain: false,
  patientRelationship: null,
  complaintArea: null,
  complaintAnswers: {},
  generalSymptomCodes: [],
  symptomCodes: [],
  syndromeIds: [],
  syndromeLabels: [],
  questionSetId: null,
  answers: {},
  triageOutcomeId: null,
  triageSeverity: null,
  triageConditionCode: null,
  triageConditionLabel: null,
  triageGuidanceEn: null,
  triageIpcGuidanceEn: null,
  referralRequired: false,
  referralCode: null,
  referralOutcome: null,
  referralOutcomeReason: null,
  referralDestinationName: null,
};

export default function NewEchoEncounterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeFacility, userId } = useSession();
  const { data: destinationFacilities = [] } = useDestinationFacilities(activeFacility.facilityId);
  const { setHasEncounterToday } = useZeroReport();
  const [state, setState] = useState<EchoEncounterState>(INITIAL_STATE);
  const [encounterCode] = useState(() => generateEncounterCode());
  const [sessionCode] = useState(() => generateSessionCode());
  const [, setCompleting] = useState(false);

  const { data: anonConsentText } = useActiveConsentText("anonymous_screening");
  const { data: identifiedConsentText } = useActiveConsentText(
    "identified_referral",
  );

  // ── Consent record helper ──────────────────────────────────────────────
  async function saveConsentRecord(
    encounterId: string,
    consentId: string,
    kind: "identified_referral" | "anonymous_screening",
    method: "verbal_attestation" | "drawn_signature" | "typed_signature",
    signature?: string,
    textVersionId?: string | null,
  ) {
    const supabase = createClient();
    let verId = textVersionId;
    if (!verId) {
      const { data: ver } = await supabase
        .from("consent_text_versions")
        .select("id")
        .eq("kind", kind)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      verId = ver?.id || "00000000-0000-0000-0000-000000000001";
    }

    const consentPayload: Record<string, unknown> = {
      id: consentId,
      encounter_id: encounterId,
      text_version_id: verId,
      kind,
      method,
      signature_data: signature ?? null,
      clinician_attested_by: userId,
    };

    try {
      await supabase
        .from("consents")
        .upsert(consentPayload as never, { onConflict: "id" });
    } catch (e) {
      console.warn("Direct consent upsert note:", e);
    }
    try {
      await syncController.enqueue(
        "consent",
        consentId,
        "insert",
        consentPayload,
      );
    } catch (e) {
      console.warn("Offline consent enqueue note:", e);
    }
  }

  // ── Step 1: Request logged ──────────────────────────────────────────────
  function handleRequestComplete(data: RequestData) {
    setState((s) => ({
      ...s,
      requestType: data.requestType,
      step: "presence_age",
    }));
  }

  // ── Step 2: save surveillance demographics before the look-check ─────────
  async function handlePresenceAgeComplete(data: PresenceAgeData) {
    const encounterId = state.encounterId ?? crypto.randomUUID();
    if (!state.encounterId) {
      const encounterPayload = {
        id: encounterId,
        organization_id: activeFacility.organizationId,
        facility_id: activeFacility.facilityId,
        clinician_id: userId,
        patient_id: null,
        encounter_code: encounterCode,
        session_code: sessionCode,
        workflow_mode: "echo" as const,
        privacy_mode: state.privacyMode,
        status: "in_progress" as const,
      };
      const demoPayload = {
        encounter_id: encounterId,
        full_name: null,
        phone_e164: null,
        patient_code: null,
        age_band: data.ageBand,
        sex: data.sex,
        sex_other: false,
        pregnancy_status: data.pregnancyStatus,
        occupation_type: "other",
        insurance_status: "no_insurance",
        education_level: "none_primary",
      };
      try {
        const supabase = createClient();
        await supabase.from("encounters").upsert(encounterPayload, { onConflict: "id" });
        await supabase.from("encounter_demographics").upsert(demoPayload as never, { onConflict: "encounter_id" });
        await syncController.enqueue("encounter", encounterId, "insert", encounterPayload);
        await syncController.enqueue("encounter_demographics", encounterId, "insert", demoPayload);
        if (state.requestType) {
          const note = {
            ...requestLogPayload(encounterId, state.requestType, userId),
            physical_examination: `Screening context: relationship ${data.relationship}; patient ${data.presence}; sex ${data.sex}; age ${data.ageBand}; pregnancy ${data.pregnancyStatus ?? "not applicable"}`,
          };
          await supabase.from("clinical_notes").upsert(note, { onConflict: "encounter_id" });
          await syncController.enqueue("clinical_notes", encounterId, "insert", note);
        }
        setHasEncounterToday();
      } catch (error) {
        console.warn("Early demographic save note:", error);
      }
    } else {
      try {
        const supabase = createClient();
        const demographicChanges = { age_band: data.ageBand, sex: data.sex, pregnancy_status: data.pregnancyStatus };
        await supabase.from("encounter_demographics").update(demographicChanges).eq("encounter_id", encounterId);
        await syncController.enqueue("encounter_demographics", encounterId, "update", { encounter_id: encounterId, ...demographicChanges });
        const note = {
          ...requestLogPayload(encounterId, state.requestType ?? "", userId),
          physical_examination: `Screening context: relationship ${data.relationship}; patient ${data.presence}; sex ${data.sex}; age ${data.ageBand}; pregnancy ${data.pregnancyStatus ?? "not applicable"}`,
        };
        await supabase.from("clinical_notes").upsert(note, { onConflict: "encounter_id" });
        await syncController.enqueue("clinical_notes", encounterId, "update", note);
      } catch (error) {
        console.warn("Demographic update note:", error);
      }
    }
    setState((s) => ({
      ...s,
      encounterId,
      sessionCode: s.privacyMode === "anonymous" ? sessionCode : null,
      patientRelationship: data.relationship,
      presence: data.presence,
      ageBand: data.ageBand,
      sex: data.sex,
      pregnancyStatus: data.pregnancyStatus,
      isMinor: data.isMinor,
      caregiverReported: data.presence === "at_home",
      answers: { ...s.answers, PATIENT_RELATIONSHIP: data.relationship, PREGNANCY_STATUS: data.pregnancyStatus, PATIENT_PRESENCE: data.presence },
      step: "syndrome",
    }));
  }

  // ── Step 3: visible look-check / caregiver questions ───────────────────
  function handleLookCheckComplete(result: LookCheckResult) {
    if (!result.primarySignCode) {
      // A caregiver "Don't know" answer cannot end routine. Use the existing
      // OTHER_PRIORITY triage path after details are captured so the record is
      // marked urgent without inventing a diagnosis.
      setState((s) => ({
        ...s,
        dangerSignCodes: [],
        primaryDangerSignCode: null,
        caregiverReported: result.caregiverReported,
        lookCheckUncertain: result.hasUnknown,
        syndromeIds: result.hasUnknown ? ["OTHER_PRIORITY"] : [],
        syndromeLabels: result.hasUnknown ? ["Caregiver report needs patient review"] : [],
        questionSetId: result.hasUnknown ? "look_check_caregiver_unknown" : null,
        answers: result.hasUnknown
          ? { LOOK_CHECK_UNKNOWN: "yes", CAREGIVER_REPORTED: true }
          : { CAREGIVER_REPORTED: result.caregiverReported },
        step: "consent",
      }));
    } else {
      setState((s) => ({
        ...s,
        dangerSignCodes: result.selectedSignCodes,
        primaryDangerSignCode: result.primarySignCode,
        caregiverReported: result.caregiverReported,
        lookCheckUncertain: result.hasUnknown,
        symptomCodes: result.selectedSignCodes,
        syndromeIds: result.syndromeId ? [result.syndromeId] : [],
        syndromeLabels: result.syndromeLabel ? [result.syndromeLabel] : [],
        answers: { ...result.answers, CAREGIVER_REPORTED: result.caregiverReported },
        referralCode: s.referralCode ?? generateReferralCode(activeFacility.facilityCode),
        step: "emergency",
      }));

      // Show refer-now before any network write. Queue the danger sign locally
      // so an encounter stopped at this screen still retains its surveillance context.
      const encounterId = state.encounterId;
      if (encounterId) {
        const signNote = {
          encounter_id: encounterId,
          chief_complaint: state.requestType,
          physical_examination: `Screening context: relationship ${state.patientRelationship}; patient ${state.presence}; sex ${state.sex}; age ${state.ageBand}; pregnancy ${state.pregnancyStatus ?? "not applicable"}. Look-check danger signs: ${result.selectedSignCodes.join(", ")}; primary: ${result.primarySignCode}; caregiver-reported: ${result.caregiverReported}`,
          updated_by: userId,
        };
        void (async () => {
          try {
            await syncController.enqueue("clinical_notes", encounterId, "insert", signNote);
            await createClient().from("clinical_notes").upsert(signNote, { onConflict: "encounter_id" });
          } catch (error) {
            console.warn("Look-check sign save note:", error);
          }
        })();
      }
    }
  }

  // ── Step 4: consent complete ────────────────────────────────────────────
  async function handleDemographicsComplete(data: DetailsConsentResult) {
    const documentedComplaintArea = documentedDangerSignComplaintArea(state.primaryDangerSignCode);
    const capturedComplaintArea = state.complaintArea ?? documentedComplaintArea;
    const nextStep: EchoStep = nextStepAfterDetails({
      primaryDangerSignCode: state.primaryDangerSignCode,
      hasDangerSign: state.dangerSignCodes.length > 0,
      complaintAreaCaptured: Boolean(capturedComplaintArea),
    });

    // The encounter and demographics were saved at Step 2. Attach consent to
    // that record without creating a second encounter.
    if (state.encounterId) {
      const consentId = state.consentId ?? crypto.randomUUID();
      try {
        await saveConsentRecord(state.encounterId, consentId, "anonymous_screening", "verbal_attestation", undefined, anonConsentText?.id);
      } catch (error) {
        console.warn("Consent save note:", error);
      }
      setState((s) => ({
        ...s,
        consentId,
        patientRelationship: data.relationship,
        sex: data.sex,
        locale: data.locale,
        complaintArea: capturedComplaintArea,
        answers: {
          ...s.answers,
          PATIENT_RELATIONSHIP: data.relationship,
          CONSENTED_BY: data.consentedBy,
          PREGNANCY_STATUS: data.pregnancyStatus,
          ...(capturedComplaintArea ? { COMPLAINT_AREA: capturedComplaintArea } : {}),
        },
        step: nextStep,
      }));
      return;
    }

    const encounterId = crypto.randomUUID();
    const consentId = crypto.randomUUID();
    let patientId: string | null = null;
    let patientName: string | null = null;
    let patientCode: string | null = null;

    const supabase = createClient();

    try {
      if (state.privacyMode === "identified") {
        if (data.existingPatientId) {
          patientId = data.existingPatientId;
          patientName = data.fullName || "Patient";
        } else {
          // Create new patient
          patientId = crypto.randomUUID();
          patientCode = generatePatientCode();
          patientName = data.fullName || "Patient";

          const formattedPhone = data.phone
            ? data.phone.startsWith("+")
              ? data.phone
              : `+234${data.phone.replace(/^0/, "")}`
            : null;

          const patientPayload = {
            id: patientId,
            organization_id: activeFacility.organizationId,
            facility_id: activeFacility.facilityId,
            patient_code: patientCode,
            full_name: patientName,
            phone_e164: formattedPhone,
            age_band: data.ageBand,
            sex:
              data.sex === "other_not_stated" ? ("unknown" as const) : data.sex,
            pregnancy_status: data.pregnancyStatus ?? null,
            occupation_type: data.occupationType,
            created_by: userId,
          };

          try {
            await supabase
              .from("patients")
              .upsert(patientPayload, { onConflict: "id" });
          } catch (pErr) {
            console.warn("Direct patient upsert note:", pErr);
          }
          await syncController.enqueue(
            "patient",
            patientId,
            "insert",
            patientPayload,
          );
        }
      }

      const encounterPayload = {
        id: encounterId,
        organization_id: activeFacility.organizationId,
        facility_id: activeFacility.facilityId,
        clinician_id: userId,
        patient_id: patientId,
        encounter_code: encounterCode,
        session_code: state.privacyMode === "anonymous" ? sessionCode : null,
        workflow_mode: "echo" as const,
        privacy_mode: state.privacyMode,
        status: "in_progress" as const,
      };

      await supabase
        .from("encounters")
        .upsert(encounterPayload, { onConflict: "id" });
      await syncController.enqueue(
        "encounter",
        encounterId,
        "insert",
        encounterPayload,
      );

      // Snapshot demographics for the encounter
      const demoPayload = {
        encounter_id: encounterId,
        full_name:
          state.privacyMode === "identified"
            ? (data.fullName ?? patientName)
            : null,
        phone_e164:
          state.privacyMode === "identified" && data.phone
            ? data.phone.startsWith("+")
              ? data.phone
              : `+234${data.phone.replace(/^0/, "")}`
            : null,
        patient_code: patientCode,
        age_band: data.ageBand,
        sex:
          data.sex === "other_not_stated"
            ? ("unknown" as const)
            : (data.sex as "female" | "male" | "intersex" | "unknown"),
        sex_other: data.sex === "other_not_stated",
        pregnancy_status: data.pregnancyStatus ?? null,
        occupation_type: data.occupationType,
        insurance_status: data.insuranceStatus,
        education_level: data.educationLevel,
        // Fields removed per AIR-826:
        // distance_from_outlet: removed
        // visit_type: removed
      };

      try {
        await supabase
          .from("encounter_demographics")
          .upsert(demoPayload as never, { onConflict: "encounter_id" });
      } catch (demoErr) {
        console.warn("encounter_demographics upsert note:", demoErr);
      }

      await syncController.enqueue(
        "encounter_demographics",
        encounterId,
        "insert",
        demoPayload,
      );

      // Every written journey starts with "Logs the request". Persist the
      // structured request code in the existing clinical-note record instead
      // of leaving it only in transient React state.
      if (state.requestType) {
        const requestNotePayload = requestLogPayload(encounterId, state.requestType, userId);
        try {
          await supabase
            .from("clinical_notes")
            .upsert(requestNotePayload, { onConflict: "encounter_id" });
        } catch (requestNoteError) {
          console.warn("Request log upsert note:", requestNoteError);
        }
        try {
          await syncController.enqueue(
            "clinical_notes",
            encounterId,
            "insert",
            requestNotePayload,
          );
        } catch (requestQueueError) {
          console.warn("Request log queue note:", requestQueueError);
        }
      }

      // Save consent record according to mode
      if (state.privacyMode === "identified") {
        const method =
          state.signatureMethod === "draw"
            ? "drawn_signature"
            : "typed_signature";
        await saveConsentRecord(
          encounterId,
          consentId,
          "identified_referral",
          method,
          state.signatureText,
          identifiedConsentText?.id,
        );
      } else {
        await saveConsentRecord(
          encounterId,
          consentId,
          "anonymous_screening",
          "verbal_attestation",
          undefined,
          anonConsentText?.id,
        );
      }

      // Logging an encounter updates daily zero report
      setHasEncounterToday();
    } catch (err) {
      console.warn("Demographics complete note:", err);
    }

    // Danger signs were already collected at the look-check step (before
    // consent). Route straight into the matching follow-up step rather than
    // back through the look-check.
    setState((s) => ({
      ...s,
      encounterId,
      patientId,
      patientName,
      patientRelationship: data.relationship,
      sex: data.sex,
      locale: data.locale,
      complaintArea: capturedComplaintArea,
      answers: {
        ...s.answers,
        PATIENT_RELATIONSHIP: data.relationship,
        CONSENTED_BY: data.consentedBy,
        PREGNANCY_STATUS: data.pregnancyStatus,
        ...(capturedComplaintArea ? { COMPLAINT_AREA: capturedComplaintArea } : {}),
      },
      sessionCode: state.privacyMode === "anonymous" ? sessionCode : null,
      consentId,
      step: nextStep,
    }));
  }

  // ── Complete encounter ─────────────────────────────────────────────────
  async function completeEncounter(encounterId: string) {
    setCompleting(true);
    try {
      const completedAt = new Date().toISOString();
      const supabase = createClient();

      // 1. Direct encounters update in Supabase (confirmed working)
      const { error: updateError } = await supabase
        .from("encounters")
        .update({ status: "completed", completed_at: completedAt })
        .eq("id", encounterId);

      if (
        updateError &&
        !updateError.message?.includes("Completed encounters are immutable")
      ) {
        console.warn("Direct encounters update note:", updateError);
      }

      // 2. Try RPC if present
      try {
        await supabase.rpc(
          "complete_encounter" as never,
          { p_encounter_id: encounterId } as never,
        );
      } catch {}

      // 3. Mark completed in Dexie local drafts
      try {
        await db.draftEncounters.update(encounterId, { status: "completed" });
        const pendingForEncounter = await db.outbox
          .filter((i) => i.entityId === encounterId)
          .toArray();
        for (const item of pendingForEncounter) {
          await db.outbox.update(item.id, {
            syncedAt: Date.now(),
            lastError: null,
          });
        }
      } catch (dexieErr) {
        console.warn("Dexie local update note:", dexieErr);
      }

      // 4. Enqueue status update in sync queue
      try {
        await syncController.enqueueAndSync(
          "encounter_status",
          encounterId,
          "update",
          {
            id: encounterId,
            status: "completed",
            completed_at: completedAt,
          },
        );
      } catch (syncErr) {
        console.warn("Sync queue note:", syncErr);
      }

      await queryClient.invalidateQueries({ queryKey: ["encounters"] });
      await queryClient.invalidateQueries({ queryKey: ["referrals"] });
    } catch (err) {
      console.error("Failed to complete encounter:", err);
    } finally {
      setCompleting(false);
    }
  }

  return (
    <div className="w-full flex flex-col gap-2 pb-12">
      {/* Top Header */}
      <EncounterHeader
        title={
          state.privacyMode === "identified" && state.patientName
            ? state.patientName
            : "Create new encounter"
        }
        onBack={() => {
          if (state.step === "request") {
            router.back();
          } else if (state.step === "presence_age") {
            setState((s) => ({ ...s, step: "request" }));
          } else if (state.step === "syndrome") {
            setState((s) => ({ ...s, step: "presence_age" }));
          } else if (state.step === "emergency") {
            setState((s) => ({ ...s, step: "syndrome" }));
          } else if (state.step === "consent") {
            setState((s) => ({
              ...s,
              step: s.primaryDangerSignCode ? "emergency" : "syndrome",
            }));
          } else if (state.step === "complaint") {
            setState((s) => ({ ...s, step: "consent" }));
          } else if (state.step === "complaint_questions") {
            setState((s) => ({ ...s, step: "complaint" }));
          } else if (state.step === "triage") {
            setState((s) => ({
              ...s,
              step:
                s.primaryDangerSignCode === "L8" && s.complaintArea
                  ? "complaint_questions"
                  : s.dangerSignCodes.length > 0 || s.lookCheckUncertain
                    ? "consent"
                    : "complaint_questions",
            }));
          } else if (state.step === "referral") {
            setState((s) => ({ ...s, step: "triage" }));
          } else {
            router.back();
          }
        }}
      />

      {/* Step 1: Request logged */}
      {state.step === "request" && (
        <StepRequest
          initialValue={state.requestType ?? undefined}
          onContinue={handleRequestComplete}
          onPrevious={() => router.back()}
        />
      )}

      {/* Step 2: relationship, presence and demographics */}
      {state.step === "presence_age" && (
        <StepPresenceAge
          initialPresence={state.presence ?? ""}
          initialAgeBand={state.ageBand}
          initialRelationship={state.patientRelationship}
          initialSex={state.sex === "other_not_stated" ? null : state.sex}
          initialPregnancyStatus={state.pregnancyStatus}
          onContinue={(data) => void handlePresenceAgeComplete(data)}
          onPrevious={() => setState((s) => ({ ...s, step: "request" }))}
        />
      )}

      {/* Step 3: Look-check (IDSR danger signs) */}
      {state.step === "syndrome" && (
        <StepLookCheck
          presence={state.presence ?? "with_me"}
          ageBand={state.ageBand}
          onPrevious={() => setState((s) => ({ ...s, step: "presence_age" }))}
          onContinue={handleLookCheckComplete}
        />
      )}

      {/* Immediate refer-now guidance precedes consent and classifies while transport is arranged. */}
      {state.step === "emergency" && state.primaryDangerSignCode && (
        <StepEmergency
          primarySignCode={state.primaryDangerSignCode}
          ageBand={state.ageBand}
          caregiverReported={state.caregiverReported}
          referralCode={state.referralCode ?? generateReferralCode(activeFacility.facilityCode)}
          destinationName={destinationFacilities[0]?.name || REFERRAL_FACILITIES[0].name}
          destinationPhone={destinationFacilities[0]?.phone_e164 || REFERRAL_FACILITIES[0].phone_e164}
          onPrevious={() => setState((s) => ({ ...s, step: "syndrome" }))}
          onComplete={(questionSetId, emergencyAnswers) =>
            setState((s) => ({
              ...s,
              questionSetId,
              answers: { ...s.answers, ...emergencyAnswers },
              complaintArea:
                s.primaryDangerSignCode === "L8"
                  ? complaintAreaForL8Answers(emergencyAnswers)
                  : s.complaintArea,
              step: "consent",
            }))
          }
        />
      )}

      {/* Step 4: consent only */}
      {state.step === "consent" && (
        <StepDetailsConsent
          presence={state.presence ?? "with_me"}
          ageBand={state.ageBand}
          sex={state.sex === "other_not_stated" ? "male" : state.sex}
          pregnancyStatus={state.pregnancyStatus}
          relationship={state.patientRelationship ?? "myself"}
          isMinor={state.isMinor}
          caregiverReported={state.caregiverReported}
          continueLabel={
            state.primaryDangerSignCode === "L8"
              ? "Continue to questions"
              : state.dangerSignCodes.length > 0
                ? "Continue to result"
                : "Continue to complaint"
          }
          onContinue={(data) => void handleDemographicsComplete(data)}
          onPrevious={() =>
            setState((s) => ({
              ...s,
              step: s.primaryDangerSignCode ? "emergency" : "syndrome",
            }))
          }
        />
      )}

      {/* Step 4: one complaint area replaces legacy symptom tiles. */}
      {state.step === "complaint" && (
        <StepComplaintArea
          initialArea={state.complaintArea}
          onPrevious={() => setState((s) => ({ ...s, step: "consent" }))}
          continueLabel={state.dangerSignCodes.length > 0 ? "Continue to result" : undefined}
          onContinue={(area) =>
            setState((s) => ({
              ...s,
              complaintArea: area,
              answers: { ...s.answers, COMPLAINT_AREA: area },
              step: nextStepAfterComplaint(s.dangerSignCodes.length > 0),
            }))
          }
        />
      )}

      {/* Step 5: only the selected A-F set, with A7/A8 bridges. */}
      {state.step === "complaint_questions" && state.encounterId && state.complaintArea && (
        <StepComplaintQuestions
          area={state.complaintArea}
          ageBand={state.ageBand}
          encounterId={state.encounterId}
          pregnancyStatus={
            typeof state.answers.PREGNANCY_STATUS === "string"
              ? state.answers.PREGNANCY_STATUS
              : null
          }
          caregiverReported={state.caregiverReported}
          initialAnswers={state.complaintAnswers}
          onPrevious={() => setState((s) => ({ ...s, step: "complaint" }))}
          onComplete={(questionSetId, complaintAnswers) =>
            setState((s) => ({
              ...s,
              questionSetId,
              complaintAnswers,
              answers: { ...s.answers, ...complaintAnswers, COMPLAINT_AREA: s.complaintArea },
              generalSymptomCodes: s.complaintArea ? [`COMPLAINT_${s.complaintArea}`] : [],
              step: "triage",
            }))
          }
        />
      )}

      {/* Step 6: Severity / Triage Assessment */}
      {state.step === "triage" && state.encounterId && (
        <StepTriage
          encounterId={state.encounterId}
          syndromeIds={state.syndromeIds}
          generalSymptomCodes={state.generalSymptomCodes}
          questionSetId={
            state.questionSetId || "00000000-0000-0000-0000-000000000000"
          }
          answers={state.answers}
          caregiverReported={state.caregiverReported}
          onDone={(outcome) => {
            if (outcome.referralRequired) {
              // Only show referral when clinically indicated (AIR-826)
              setState((s) => ({
                ...s,
                triageOutcomeId: outcome.id,
                triageSeverity: outcome.severity,
                triageConditionCode: outcome.conditionCode,
                triageConditionLabel: outcome.conditionLabel,
                triageGuidanceEn: outcome.guidanceEn,
                triageIpcGuidanceEn: outcome.ipcGuidanceEn,
                referralRequired: true,
                referralCode: s.referralCode ?? generateReferralCode(activeFacility.facilityCode),
                step: "referral",
              }));
            } else {
              // Routine cases: skip referral, mark completed immediately
              void completeEncounter(state.encounterId!);
              setState((s) => ({
                ...s,
                triageOutcomeId: outcome.id,
                triageSeverity: outcome.severity,
                triageConditionCode: outcome.conditionCode,
                triageConditionLabel: outcome.conditionLabel,
                triageGuidanceEn: outcome.guidanceEn,
                triageIpcGuidanceEn: outcome.ipcGuidanceEn,
                referralRequired: false,
                step: "complete",
              }));
            }
          }}
        />
      )}

      {/* Step 7: Referral (only when referralRequired) */}
      {state.step === "referral" && state.encounterId && (
        <StepReferral
          encounterId={state.encounterId}
          privacyMode={state.privacyMode}
          consentId={state.consentId}
          referralCode={state.referralCode ?? generateReferralCode(activeFacility.facilityCode)}
          severity={state.triageSeverity ?? "urgent"}
          conditionCode={state.triageConditionCode ?? "UNCLASSIFIED"}
          caregiverReported={state.caregiverReported}
          requiresMaternityCapability={state.answers.PREGNANCY_STATUS === "pregnant"}
          onComplete={(completion) => {
            void completeEncounter(state.encounterId!);
            setState((s) => ({
              ...s,
              referralOutcome: completion.outcome,
              referralOutcomeReason: completion.reason,
              referralDestinationName: completion.destinationName,
              step: "complete",
            }));
          }}
        />
      )}

      {/* Step 8: Complete */}
      {state.step === "complete" && state.encounterId && (
        <EncounterCompletedModal
          patientName={
            state.privacyMode === "identified"
              ? (state.patientName ?? "Patient")
              : "Anonymous patient"
          }
          isAnonymous={state.privacyMode === "anonymous"}
          category={state.triageConditionCode === "WOUND_ROUTINE" ? "wound" : state.triageConditionLabel}
          severity={state.triageSeverity}
          recommendation={resultRecommendation(
            state.triageConditionCode ?? "UNCLASSIFIED",
            state.triageSeverity ?? "routine",
            state.referralRequired,
          )}
          referralOutcome={state.referralRequired ? state.referralOutcome : "not_required"}
          referralReason={state.referralOutcomeReason}
          referralDestination={state.referralDestinationName}
          ttAdvised={state.answers.OTHER_MAIN_PROBLEM === "injury_or_wound"}
          onReturnHome={() => {
            toast.success("Encounter completed");
            router.push("/home");
          }}
        />
      )}
    </div>
  );
}
