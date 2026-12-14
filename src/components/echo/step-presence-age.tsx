"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { IDSR_AGE_BANDS, PRESENCE_OPTIONS, isMinorAgeBand, type PatientPresence } from "@/lib/reference/request-options";
import type { PatientRelationship } from "@/components/echo/step-details-consent";
import type { DemographicsData } from "@/components/echo/step-demographics";

type PregnancyChoice = Exclude<DemographicsData["pregnancyStatus"], null>;
export interface PresenceAgeData {
  relationship: PatientRelationship;
  presence: PatientPresence;
  ageBand: string;
  sex: "male" | "female";
  pregnancyStatus: DemographicsData["pregnancyStatus"];
  isMinor: boolean;
}

interface StepPresenceAgeProps {
  initialPresence?: PatientPresence | "";
  initialAgeBand?: string;
  initialRelationship?: PatientRelationship | null;
  initialSex?: "male" | "female" | null;
  initialPregnancyStatus?: DemographicsData["pregnancyStatus"];
  onContinue: (data: PresenceAgeData) => void;
  onPrevious?: () => void;
}

function Choices<T extends string>({ label, ha, options, value, onChange, error }: {
  label: string; ha: string; options: { value: T; label: string; ha: string }[];
  value: T | ""; onChange: (value: T) => void; error?: string;
}) {
  return <section className={cn("border-b bg-white py-4 sm:rounded-[16px] sm:border sm:p-6", error ? "border-[#e05338]" : "border-[#e4e8ec]")}>
    <h3 className="font-medium text-[#242b33]">{label} <span className="text-[#d44424]">*</span></h3>
    <p className="mb-3 text-xs text-[#6e8298]">{ha}</p>
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2", options.length === 2 ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2")}>
      {options.map(option => <button key={option.value} type="button" role="radio" aria-checked={value === option.value} onClick={() => onChange(option.value)} className={cn("flex min-h-12 items-center justify-between gap-2 rounded-[12px] border px-3 py-3 text-left text-sm", value === option.value ? "border-[#0073f3] bg-[#f0f7ff] text-[#005bbf] ring-1 ring-[#0073f3]" : "border-[#dfe5eb] text-[#242b33]")}>
        <span>{option.label}<span className="block text-xs font-normal text-[#6e8298]">{option.ha}</span></span>{value === option.value && <Check className="size-4 shrink-0" />}
      </button>)}
    </div>
    {error && <p role="alert" className="mt-2 text-xs font-medium text-[#d44424]">{error}</p>}
  </section>;
}

export function StepPresenceAge({ initialPresence = "", initialAgeBand = "", initialRelationship = null, initialSex = null, initialPregnancyStatus = null, onContinue, onPrevious }: StepPresenceAgeProps) {
  const [who, setWho] = useState<"myself" | "someone_else" | "">(initialRelationship === "myself" ? "myself" : initialRelationship ? "someone_else" : "");
  const [person, setPerson] = useState<"my_child" | "someone_else" | "">(initialRelationship && initialRelationship !== "myself" ? initialRelationship : "");
  const [presence, setPresence] = useState<PatientPresence | "">(initialPresence);
  const [sex, setSex] = useState<"male" | "female" | "">(initialSex ?? "");
  const [ageBand, setAgeBand] = useState(initialAgeBand);
  const [pregnancy, setPregnancy] = useState<PregnancyChoice | "">(initialPregnancyStatus ?? "");
  const [touched, setTouched] = useState(false);
  const adultSelected = who === "someone_else" && person === "someone_else";
  const ageOptions = adultSelected ? IDSR_AGE_BANDS.filter(band => !band.isMinor) : IDSR_AGE_BANDS;
  const ageBandAllowed = ageOptions.some(band => band.value === ageBand);
  const showPregnancy = sex === "female" && ageBandAllowed && ageBand === "18_to_49";
  const canContinue = Boolean(who && (who === "myself" || (person && presence)) && sex && ageBandAllowed && (!showPregnancy || pregnancy));
  const error = (missing: boolean) => touched && missing ? "Required — choose an answer." : undefined;

  return <div className="w-full pb-28">
    <div className="flex flex-col gap-4 sm:rounded-[20px] sm:bg-[#f9f9f9] sm:p-10">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-[#0590f9]">Step 2 of 6</p><h2 className="mt-1 text-xl font-semibold text-[#001f3e] sm:text-2xl">Who is this medicine for?</h2><p className="text-xs text-[#6e8298]">Wannan maganin na wa ne?</p></div>
      <Choices label="Who is this medicine for?" ha="Wannan maganin na wa ne?" options={[{ value: "myself", label: "Myself", ha: "Ni kaina" }, { value: "someone_else", label: "Someone else", ha: "Wani mutum" }]} value={who} onChange={value => { setWho(value); if (value === "myself") { setPerson(""); setPresence("with_me"); } else if (who !== value) setPresence(""); }} error={error(!who)} />
      {who === "someone_else" && <>
        <Choices label="Who is this person?" ha="Wane ne wannan mutumin?" options={[{ value: "my_child", label: "My child", ha: "Yaro na" }, { value: "someone_else", label: "An adult", ha: "Babba" }]} value={person} onChange={value => { setPerson(value); if (value === "someone_else" && isMinorAgeBand(ageBand)) { setAgeBand(""); setPregnancy(""); } }} error={error(!person)} />
        <Choices label="Is the patient here now?" ha="Shin majiyyacin yana nan yanzu?" options={PRESENCE_OPTIONS.map(o => ({ value: o.value, label: o.label_en, ha: o.label_ha }))} value={presence} onChange={setPresence} error={error(!presence)} />
      </>}
      <Choices label="Sex" ha="Jinsi" options={[{ value: "male", label: "Male", ha: "Namiji" }, { value: "female", label: "Female", ha: "Mace" }]} value={sex} onChange={value => { setSex(value); if (value !== "female") setPregnancy(""); }} error={error(!sex)} />
      <Choices label="How old is the patient?" ha="Shekarun majiyyacin" options={ageOptions.map(b => ({ value: b.value, label: b.label_en, ha: b.label_ha }))} value={ageBandAllowed ? ageBand : ""} onChange={setAgeBand} error={error(!ageBandAllowed)} />
      {showPregnancy && <Choices label="Pregnant?" ha="Tana da ciki?" options={[{ value: "pregnant", label: "Yes", ha: "I" }, { value: "not_pregnant", label: "No", ha: "A'a" }, { value: "not_sure", label: "Don't know", ha: "Ban sani ba" }]} value={pregnancy} onChange={setPregnancy} error={error(!pregnancy)} />}
    </div>
    <div className="encounter-action-bar">
      {onPrevious ? <button type="button" onClick={onPrevious} className="min-h-12 rounded-[12px] border border-[#e4e8ec] bg-white px-5">Previous</button> : <span />}
      <button type="button" aria-label="Continue to look-check" aria-disabled={!canContinue} onClick={() => { setTouched(true); if (!canContinue || !who || !sex || !ageBandAllowed) return; onContinue({ relationship: who === "myself" ? "myself" : person as PatientRelationship, presence: who === "myself" ? "with_me" : presence as PatientPresence, ageBand, sex, pregnancyStatus: showPregnancy ? pregnancy as PregnancyChoice : null, isMinor: isMinorAgeBand(ageBand) }); }} className={cn("min-h-12 whitespace-nowrap rounded-[12px] bg-[#0073f3] px-5 sm:px-7 font-medium text-white", !canContinue && "opacity-50")}><span className="sm:hidden">Continue</span><span className="hidden sm:inline">Continue to look-check</span></button>
    </div>
  </div>;
}
