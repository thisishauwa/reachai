"use client";

import { useState } from "react";
import { Check, Flag, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PatientPresence } from "@/lib/reference/request-options";
import type { DemographicsData } from "@/components/echo/step-demographics";

export type PatientRelationship = "myself" | "my_child" | "someone_else";
export interface DetailsConsentResult extends DemographicsData {
  relationship: PatientRelationship;
  locale: "en" | "ha";
  verbalAttested: true;
  consentedBy: "adult_patient" | "accompanying_adult" | "person_reporting" | "unaccompanied_minor";
}

interface StepDetailsConsentProps {
  presence: PatientPresence;
  ageBand: string;
  sex: "female" | "male";
  pregnancyStatus: DemographicsData["pregnancyStatus"];
  relationship: PatientRelationship;
  isMinor: boolean;
  caregiverReported: boolean;
  continueLabel?: string;
  onContinue: (data: DetailsConsentResult) => void;
  onPrevious?: () => void;
}

export function StepDetailsConsent({ presence, ageBand, sex, pregnancyStatus, relationship, isMinor, caregiverReported, continueLabel = "Continue to complaint", onContinue, onPrevious }: StepDetailsConsentProps) {
  const [attested, setAttested] = useState(false);
  const consentedBy: DetailsConsentResult["consentedBy"] = presence === "at_home" ? "person_reporting" : isMinor && relationship === "myself" ? "unaccompanied_minor" : isMinor || relationship === "my_child" ? "accompanying_adult" : "adult_patient";
  const confirmation = {
    adult_patient: "Consent given by the patient, who is an adult and present.",
    accompanying_adult: "Consent given by the accompanying adult for the minor.",
    person_reporting: "Consent given by the person reporting.",
    unaccompanied_minor: "The minor is unaccompanied. Screening and referral proceed; this record is flagged.",
  }[consentedBy];
  const confirmationHa = {
    adult_patient: "Majiyyacin da yake babba kuma yana nan ya bayar da izini.",
    accompanying_adult: "Babban da ya raka yaron ya bayar da izini.",
    person_reporting: "Mutumin da yake bayar da rahoton ya bayar da izini.",
    unaccompanied_minor: "Yaron bai zo da babba ba. Za a ci gaba da tantancewa da turawa; za a yi wa bayanan alama.",
  }[consentedBy];
  const readAloud = isMinor || relationship === "my_child"
    ? "I will ask a few quick safety questions about this child and keep a record. The child's name is not saved. Do you agree?"
    : "I will ask a few quick safety questions and keep a record. Your name is not saved. Do you agree?";

  return <div className="w-full pb-28">
    <div className="flex flex-col gap-5 sm:rounded-[20px] sm:bg-[#f9f9f9] sm:p-10">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-[#0590f9]">Step 4 of 6 · Consent</p><h2 className="mt-1 text-xl font-semibold text-[#001f3e] sm:text-2xl">Read the consent aloud</h2><p className="mt-1 text-xs text-[#6e8298]">Karanta izinin da murya.</p></div>
      {caregiverReported && <div role="note" className="flex gap-3 rounded-[16px] border border-[#cddff3] bg-[#f0f7ff] p-4"><Flag className="size-5 shrink-0 text-[#0073f3]" /><div><p className="font-semibold text-[#0051a8]">Caregiver-reported</p><p className="text-sm text-[#315f8b]">The patient is absent. This record is flagged as reported by another person.</p><p className="text-xs text-[#315f8b]">Majiyyacin ba ya nan. Wani ne ya bayar da rahoton.</p></div></div>}
      {consentedBy === "unaccompanied_minor" && <div role="note" className="rounded-[16px] border border-[#cfd8e1] bg-[#f5f7f9] p-4"><p className="font-semibold">Unaccompanied minor — record flagged</p><p className="text-sm">Screening, advice and referral proceed as normal.</p><p className="text-xs">Yaron bai zo da babba ba; za a ci gaba da tantancewa, shawara da turawa.</p></div>}
      <section className="flex flex-col gap-4 border-l-4 border-[#cddff3] bg-white pl-4 sm:rounded-[18px] sm:border sm:p-6">
        <div className="flex gap-3"><ShieldCheck className="size-6 shrink-0 text-[#0073f3]" /><div><p className="text-xs font-bold uppercase tracking-wider text-[#0073f3]">Read this aloud</p><p className="mt-1 leading-relaxed">“{readAloud}”</p><p className="mt-1 text-xs text-[#6e8298]">[Hausa translation pending]</p></div></div>
        <button type="button" aria-pressed={attested} onClick={() => setAttested(v => !v)} className={cn("flex min-h-12 items-start gap-3 rounded-[14px] border p-4 text-left", attested ? "border-[#0073f3] bg-[#f0f7ff]" : "border-[#dfe5eb]")}><span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border", attested ? "border-[#0073f3] bg-[#0073f3] text-white" : "border-[#b8c5d1]")}>{attested && <Check className="size-3" />}</span><span><span className="block text-sm font-medium">{confirmation}</span><span className="block text-xs text-[#6e8298]">{confirmationHa}</span></span></button>
      </section>
    </div>
    <div className="encounter-action-bar">{onPrevious ? <button type="button" onClick={onPrevious} className="min-h-12 rounded-[12px] border border-[#e4e8ec] bg-white px-5">Previous</button> : <span />}<button type="button" aria-label={continueLabel} disabled={!attested} onClick={() => onContinue({ relationship, locale: "en", verbalAttested: true, consentedBy, ageBand, sex, pregnancyStatus, insuranceStatus: "no_insurance", educationLevel: "none_primary", occupationType: "other" })} className="min-h-12 whitespace-nowrap rounded-[12px] bg-[#0073f3] px-5 sm:px-7 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"><span className="sm:hidden">Continue</span><span className="hidden sm:inline">{continueLabel}</span></button></div>
  </div>;
}
