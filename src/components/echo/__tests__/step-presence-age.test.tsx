import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StepPresenceAge } from "../step-presence-age";

describe("StepPresenceAge", () => {
  it("skips presence for Myself and captures sex, age and pregnancy before look-check", () => {
    const onContinue = vi.fn();
    render(<StepPresenceAge onContinue={onContinue} />);
    fireEvent.click(screen.getByRole("radio", { name: /Myself/ }));
    expect(screen.queryByRole("radiogroup", { name: "Is the patient here now?" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Female/ }));
    fireEvent.click(screen.getByRole("radio", { name: /18 to 49/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^NoA'a$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue to look-check" }));
    expect(onContinue).toHaveBeenCalledWith(expect.objectContaining({ relationship: "myself", presence: "with_me", sex: "female", pregnancyStatus: "not_pregnant" }));
  });

  it("requires relationship and presence for Someone else", () => {
    const onContinue = vi.fn();
    render(<StepPresenceAge onContinue={onContinue} />);
    fireEvent.click(screen.getByRole("radio", { name: /Someone else/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue to look-check" }));
    expect(screen.getAllByRole("alert")).toHaveLength(4);
    fireEvent.click(screen.getByRole("radio", { name: /My child/ }));
    fireEvent.click(screen.getByRole("radio", { name: /No, at home/ }));
    fireEvent.click(screen.getByRole("radio", { name: /Male/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^Under 5/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue to look-check" }));
    expect(onContinue).toHaveBeenCalledWith(expect.objectContaining({ relationship: "my_child", presence: "at_home", sex: "male", ageBand: "under_5" }));
  });
});
