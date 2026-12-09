import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StepDetailsConsent } from "../step-details-consent";

const base = { presence: "with_me" as const, ageBand: "18_to_49", sex: "female" as const, pregnancyStatus: "not_pregnant" as const, relationship: "myself" as const, isMinor: false, caregiverReported: false, onContinue: vi.fn() };

describe("StepDetailsConsent", () => {
  it("shows only consent after look-check and passes previously captured details through", () => {
    const onContinue = vi.fn();
    render(<StepDetailsConsent {...base} onContinue={onContinue} />);
    expect(screen.queryByRole("radiogroup", { name: "Sex" })).not.toBeInTheDocument();
    expect(screen.queryByText("Pregnant?")).not.toBeInTheDocument();
    expect(screen.queryByText("Who is it for?")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Consent given by the patient/ }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to complaint/ }));
    expect(onContinue).toHaveBeenCalledWith(expect.objectContaining({ sex: "female", pregnancyStatus: "not_pregnant", relationship: "myself" }));
  });

  it("uses child consent for a child and flags an absent report", () => {
    render(<StepDetailsConsent {...base} relationship="my_child" ageBand="under_5" isMinor presence="at_home" caregiverReported />);
    expect(screen.getByText("Caregiver-reported")).toBeInTheDocument();
    expect(screen.getByText(/questions about this child/)).toBeInTheDocument();
    expect(screen.getByText(/Consent given by the person reporting/)).toBeInTheDocument();
  });

  it("flags an unaccompanied minor and allows screening to continue", () => {
    render(<StepDetailsConsent {...base} ageBand="5_to_17" isMinor />);
    expect(screen.getByText(/Unaccompanied minor — record flagged/)).toBeInTheDocument();
    expect(screen.getByText(/Screening, advice and referral proceed as normal/)).toBeInTheDocument();
  });
});
