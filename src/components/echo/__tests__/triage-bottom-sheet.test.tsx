import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TriageBottomSheet } from "../triage-bottom-sheet";

describe("TriageBottomSheet", () => {
  it("shows a referral action for a Routine TB-screening result", () => {
    const onConfirmReferral = vi.fn();
    const onCompleteRoutine = vi.fn();

    render(
      <TriageBottomSheet
        severity="routine"
        conditionLabel="Signs consistent with TB screening criteria"
        guidanceText="Refer for testing within the week."
        referralRequired
        onConfirmReferral={onConfirmReferral}
        onCompleteRoutine={onCompleteRoutine}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Continue to referral/i }));
    expect(onConfirmReferral).toHaveBeenCalledTimes(1);
    expect(onCompleteRoutine).not.toHaveBeenCalled();
  });

  it("shows completion rather than referral for a Routine no-match result", () => {
    const onConfirmReferral = vi.fn();
    const onCompleteRoutine = vi.fn();

    render(
      <TriageBottomSheet
        severity="routine"
        conditionLabel="No specific category identified"
        guidanceText="Routine advice."
        referralRequired={false}
        onConfirmReferral={onConfirmReferral}
        onCompleteRoutine={onCompleteRoutine}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Save and finish/i }));
    expect(screen.getByText(/This is not a diagnosis/i)).toBeInTheDocument();
    expect(screen.queryByText(/tetanus toxoid/i)).not.toBeInTheDocument();
    expect(onCompleteRoutine).toHaveBeenCalledTimes(1);
    expect(onConfirmReferral).not.toHaveBeenCalled();
  });

  it("shows two fired categories separately in ranked order", () => {
    render(
      <TriageBottomSheet
        severity="urgent"
        conditionCode="CHOLERA_PATTERN+TYPHOID_PATTERN"
        conditionLabel="Signs consistent with cholera; also Signs consistent with typhoid"
        guidanceText="Refer today."
        referralRequired
        onConfirmReferral={vi.fn()}
      />,
    );

    const categoryList = screen.getByText("cholera").closest("ol");
    expect(categoryList).not.toBeNull();
    const categories = categoryList ? Array.from(categoryList.querySelectorAll("li")) : [];
    expect(categories).toHaveLength(2);
    expect(categories[0]).toHaveTextContent("cholera");
    expect(categories[1]).toHaveTextContent("typhoid");
  });

  it("names vendor judgement and an unmatched pattern on the Journey 11 result", () => {
    render(<TriageBottomSheet severity="emergency" conditionCode="ACUTE_UNCLASSIFIED_VENDOR_JUDGEMENT" conditionLabel="Signs that need a clinic check" guidanceText="The vendor judged this patient to look very unwell." referralRequired onConfirmReferral={vi.fn()} />);

    expect(screen.getByText("Vendor judgement: the patient looks very unwell and needs an immediate clinic assessment.")).toBeInTheDocument();
    const category = screen.getByText("No pattern matched").closest("div");
    expect(category).toHaveTextContent("Signs that need a clinic check");
    expect(screen.queryByText("A danger sign means the patient needs an immediate clinic assessment.")).not.toBeInTheDocument();
  });

  it("shows Routine wound advice first, return signs, and no referral action", () => {
    render(<TriageBottomSheet severity="routine" conditionCode="WOUND_ROUTINE" conditionLabel="Signs consistent with a wound" guidanceText="A wound was reported." referralRequired={false} ttAdvice="Administer tetanus toxoid (TT) vaccine" onConfirmReferral={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Routine, no referral needed" })).toBeInTheDocument();
    expect(screen.getByText("a wound")).toBeInTheDocument();
    expect(screen.getByText("Administer tetanus toxoid (TT) vaccine")).toBeInTheDocument();
    expect(screen.getByText("The wound gets worse or does not heal.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Continue to referral/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save and finish/i })).toBeInTheDocument();
  });

  it("uses caregiver wording when the patient is absent", () => {
    render(<TriageBottomSheet severity="routine" conditionCode="WOUND_ROUTINE" conditionLabel="Signs consistent with a wound" guidanceText="A wound was reported." referralRequired={false} ttAdvice="When the patient comes in, give a tetanus toxoid (TT) vaccine" onConfirmReferral={vi.fn()} />);
    expect(screen.getByText("When the patient comes in, give a tetanus toxoid (TT) vaccine")).toBeInTheDocument();
  });

  it("keeps the higher-tier referral and shows TT first for an animal bite with a wound", () => {
    render(<TriageBottomSheet severity="urgent" conditionCode="RABIES_EXPOSURE_PATTERN" conditionLabel="Rabies exposure requiring assessment" guidanceText="Refer today." referralRequired ttAdvice="Administer tetanus toxoid (TT) vaccine" onConfirmReferral={vi.fn()} />);
    const doNow = screen.getByText("Do now").closest("section");
    expect(doNow?.querySelector("li")).toHaveTextContent("Administer tetanus toxoid (TT) vaccine");
    expect(screen.getByRole("button", { name: /Continue to referral/i })).toBeInTheDocument();
  });
});
