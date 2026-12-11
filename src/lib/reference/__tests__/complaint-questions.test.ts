import { describe, expect, it } from "vitest";
import { COMPLAINT_QUESTION_SETS, visibleComplaintQuestions } from "../complaint-questions";

describe("complaint question sets", () => {
  it("contains the specified number of questions in A-F", () => {
    expect(Object.fromEntries(Object.entries(COMPLAINT_QUESTION_SETS).map(([key, value]) => [key, value.length]))).toEqual({
      A: 8,
      B: 7,
      C: 7,
      D: 6,
      E: 6,
      F: 6,
    });
  });

  it("adds B1-B4 only when A7 is Yes", () => {
    expect(visibleComplaintQuestions("A", { DIARRHOEA_OR_VOMITING: "no" })).toHaveLength(8);
    const visible = visibleComplaintQuestions("A", { DIARRHOEA_OR_VOMITING: "yes" });
    expect(visible.filter((item) => item.bridgeFrom === "A7").map((item) => item.id)).toEqual(["B1", "B2", "B3", "B4"]);
  });

  it("adds cough E1, E3 and E4 only when A8 is Yes", () => {
    const visible = visibleComplaintQuestions("A", { COUGH_PRESENT: "yes" });
    expect(visible.filter((item) => item.bridgeFrom === "A8").map((item) => item.id)).toEqual(["cough E1", "cough E3", "cough E4"]);
  });

  it("stores yes/no fever once while keeping A1 fever duration distinct", () => {
    expect(COMPLAINT_QUESTION_SETS.A[0].answerKey).toBe("FEVER_DURATION");
    const feverKeys = ["C", "D", "E", "F"].map((area) =>
      COMPLAINT_QUESTION_SETS[area as keyof typeof COMPLAINT_QUESTION_SETS].find((item) => item.prompt_en.toLowerCase().includes("fever"))?.answerKey,
    );
    expect(new Set(feverKeys)).toEqual(new Set(["FEVER_PRESENT"]));
  });

  it("applies the age gates from v0.3", () => {
    expect(visibleComplaintQuestions("F", {}, "5_to_17").map((item) => item.id)).toEqual(["F1", "F2", "F4", "F6"]);
    expect(visibleComplaintQuestions("F", {}, "18_to_49").map((item) => item.id)).toEqual(["F2", "F4", "F6"]);
    expect(visibleComplaintQuestions("F", {}, "under_28_days").map((item) => item.id)).toContain("F3");
    expect(visibleComplaintQuestions("F", { WEAK_LIMB: "no", ANIMAL_BITE: "no", FEVER_PRESENT: "no" }, "5_to_17").map((item) => item.id)).toContain("F5");
  });

  it("adds every specified A2, A3 and A4/A5 follow-up only after its trigger", () => {
    const neck = visibleComplaintQuestions("A", { NECK_FLEXION: "no_stiff" }, "under_1_year");
    expect(neck.map((item) => item.id)).toEqual(expect.arrayContaining(["A2a", "A2b", "A2c"]));

    const rash = visibleComplaintQuestions("A", { RASH_PRESENT: "yes" }, "5_to_17");
    expect(rash.map((item) => item.id)).toEqual(expect.arrayContaining(["A3a", "A3b", "A3c"]));

    const lassa = visibleComplaintQuestions("A", { MALARIA_MEDICINE_NO_IMPROVEMENT: "yes" });
    expect(lassa.map((item) => item.id)).toEqual(expect.arrayContaining(["A4a", "A4b", "A4c"]));
  });

  it("loops F4 Yes into the complete fever set without asking fever twice", () => {
    const visible = visibleComplaintQuestions("F", { FEVER_PRESENT: "yes" }, "5_to_17");
    expect(visible.filter((item) => item.bridgeFrom === "F4").map((item) => item.id)).toEqual(expect.arrayContaining(["A1", "A8"]));
    expect(visible.filter((item) => item.answerKey === "FEVER_PRESENT")).toHaveLength(1);
    expect(visible.at(-1)?.id).toBe("F6");
  });

  it("keeps A6 and D4 answer keys and options while changing only their wording", () => {
    const a6 = COMPLAINT_QUESTION_SETS.A.find((item) => item.id === "A6");
    const d4 = COMPLAINT_QUESTION_SETS.D.find((item) => item.id === "D4");
    expect(a6?.answerKey).toBe("YELLOW_FEVER_EXPOSURE");
    expect(a6?.prompt_en).toMatch(/^Severe generalized body pain/);
    expect(a6?.options.map((option) => option.value)).toEqual(["yes", "no"]);
    expect(d4?.answerKey).toBe("NON_BLANCHING_SPOTS");
    expect(d4?.prompt_en).toBe("Purple or dark spots on the body?");
    expect(d4?.prompt_en).not.toMatch(/glass/i);
  });

  it("keeps F6 last whether F5 is shown or a route hides it", () => {
    const fallback = visibleComplaintQuestions("F", { WEAK_LIMB: "no", ANIMAL_BITE: "no", FEVER_PRESENT: "no" }, "5_to_17");
    expect(fallback.slice(-2).map((item) => item.id)).toEqual(["F5", "F6"]);
    const routed = visibleComplaintQuestions("F", { WEAK_LIMB: "no", ANIMAL_BITE: "yes", FEVER_PRESENT: "no" }, "5_to_17");
    expect(routed.map((item) => item.id)).not.toContain("F5");
    expect(routed.at(-1)?.id).toBe("F6");
    expect(routed.at(-1)?.answerKey).toBe("CLUSTER_REPORTED");
    expect(routed.at(-1)?.options.map((option) => option.value)).toEqual(["yes", "no", "unknown"]);
  });
});
