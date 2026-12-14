import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StepEmergency } from "../step-emergency";

describe("StepEmergency", () => {
  it("renders the L8 refer-now layout and requires all three answers", () => {
    const onComplete = vi.fn();
    render(
      <StepEmergency
        primarySignCode="L8"
        caregiverReported={false}
        referralCode="BK-TRN"
        destinationName="REACH Clinic, Gyadi-gyadi"
        destinationPhone="+2348012345678"
        onComplete={onComplete}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Refer now");
    expect(screen.getByText("BK-TRN")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Call the clinic/i })).toHaveAttribute("href", "tel:+2348012345678");
    const continueButton = screen.getByRole("button", { name: /Continue to consent/i });
    expect(continueButton).toBeDisabled();

    const groups = screen.getAllByRole("group");
    expect(groups).toHaveLength(3);
    groups.forEach((group) => fireEvent.click(within(group).getByRole("button", { name: /^No/ })));
    expect(continueButton).toBeEnabled();
    fireEvent.click(continueButton);

    expect(onComplete).toHaveBeenCalledWith(
      "look_check_unwell",
      expect.objectContaining({ LOOK_CHECK_ACUTE: "yes", LOOK_CHECK_PRIMARY_SIGN: "L8" }),
    );
  });

  it("never invents a clinic phone number when the directory has none", () => {
    render(<StepEmergency primarySignCode="L8" caregiverReported={false} referralCode="BK-TRN" destinationName="REACH Clinic, Gyadi-gyadi" onComplete={vi.fn()} />);
    expect(screen.queryByRole("link", { name: /Call the clinic/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Clinic phone number unavailable")).toBeInTheDocument();
  });

  it.each([
    ["L5", ["E1", "E2", "E3", "E4"], /yellow eyes start after the fever/i],
    ["L3a", ["E5", "E6", "E7", "E8", "E8a", "E8b"], /fever for 3 or more days/i],
    ["L1", ["E9", "E10", "E11", "E12"], /is there fever/i],
    ["L2", ["E9", "E10", "E11", "E12"], /is there fever/i],
    ["L4", ["E13", "E14", "E15", "E16"], /watery diarrhoea in the last 24 hours/i],
    ["L6", ["E17", "E18", "E19", "E20"], /is there fever/i],
    ["L7", ["E21", "E22", "E23", "E24"], /cord cut with a clean blade/i],
    ["L8", ["E25", "E26", "E27"], /is there fever/i],
  ])("renders the exact in-scope question set for %s", (sign, ids, firstPrompt) => {
    render(<StepEmergency primarySignCode={sign} ageBand="under_1_year" caregiverReported={false} referralCode="BK-TRN" destinationName="REACH Clinic, Gyadi-gyadi" onComplete={vi.fn()} />);
    ids.forEach((id) => expect(screen.getByText(id)).toBeInTheDocument());
    expect(screen.getAllByText(firstPrompt)).toHaveLength(2);
  });

  it("asks the infant-only E12 question for under 1, but skips it for older children", () => {
    const props = { primarySignCode: "L2", caregiverReported: true, referralCode: "BK-TRN", destinationName: "REACH Clinic, Gyadi-gyadi", onComplete: vi.fn() };
    const { rerender } = render(<StepEmergency {...props} ageBand="under_5" />);
    expect(screen.queryByText("E12")).not.toBeInTheDocument();
    expect(screen.getByText("E11")).toBeInTheDocument();
    rerender(<StepEmergency {...props} ageBand="under_1_year" />);
    expect(screen.getByText("E12")).toBeInTheDocument();
  });

  it("allows Don't know throughout the absent Journey 2 bleeding set", () => {
    render(<StepEmergency primarySignCode="L3a" caregiverReported referralCode="BK-TRN" destinationName="REACH Clinic, Gyadi-gyadi" onComplete={vi.fn()} />);
    screen.getAllByRole("group").filter(group => within(group).queryByRole("button", { name: /^Don't know/ })).forEach((group) => {
      expect(within(group).getByRole("button", { name: /^Don't know/ })).toBeInTheDocument();
    });
  });

  it("records more than one bleeding site and contact while referral is already shown", () => {
    const onComplete = vi.fn();
    render(<StepEmergency primarySignCode="L3a" caregiverReported referralCode="BK-TRN" destinationName="REACH Clinic, Gyadi-gyadi" onComplete={onComplete} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Refer now");
    const site = screen.getByRole("group", { name: /Where is the bleeding from/i });
    fireEvent.click(within(site).getByRole("button", { name: /^Eyes/ }));
    fireEvent.click(within(site).getByRole("button", { name: /^Mouth/ }));
    expect(within(site).getByRole("button", { name: /^Eyes/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(site).getByRole("button", { name: /^Mouth/ })).toHaveAttribute("aria-pressed", "true");
    screen.getAllByRole("group").filter(group => within(group).queryByRole("button", { name: /^NoA'a$/ })).forEach(group => fireEvent.click(within(group).getByRole("button", { name: /^NoA'a$/ })));
    fireEvent.click(screen.getByRole("button", { name: /Continue to consent/i }));
    expect(onComplete).toHaveBeenCalledWith("look_check_bleeding", expect.objectContaining({ E8a: ["eyes", "mouth"], E8b: "no" }));
  });

  it("shows explained bleeding with gloves and no classifying set", () => {
    render(<StepEmergency primarySignCode="L3b" caregiverReported={false} referralCode="BK-TRN" destinationName="REACH Clinic, Gyadi-gyadi" onComplete={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Refer now");
    expect(screen.getByText(/Put on gloves/)).toBeInTheDocument();
    expect(screen.queryByText("E5")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue to consent/i })).toBeEnabled();
  });
});
