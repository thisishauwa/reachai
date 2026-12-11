import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StepComplaintQuestions } from "../step-complaint-questions";

vi.mock("@/lib/session/session-context", () => ({ useSession: () => ({ userId: "user-1" }) }));
vi.mock("@/lib/offline/sync", () => ({ syncController: { enqueue: vi.fn().mockResolvedValue(undefined) } }));

function answer(id: string, option: RegExp) {
  const label = screen.getByText(id);
  const group = label.closest("fieldset");
  if (!group) throw new Error(`Question ${id} not found`);
  fireEvent.click(within(group).getByRole("button", { name: option }));
}

function completeSetABase(a7: "yes" | "no" = "no", a8: "yes" | "no" = "no") {
  answer("A1", /^1 to 2/);
  answer("A2", /^Yes, easily/);
  answer("A3", /^No/);
  answer("A4", /^No/);
  answer("A5", /^No/);
  answer("A6", /^No/);
  answer("A7", a7 === "yes" ? /^Yes/ : /^No/);
  answer("A8", a8 === "yes" ? /^Yes/ : /^No/);
}

describe("StepComplaintQuestions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("matches Journey 3: short fever, all negative, no bridge", () => {
    render(<StepComplaintQuestions area="A" ageBand="18_to_49" encounterId="encounter-1" onComplete={vi.fn()} />);
    expect(screen.getAllByText(/^Severe generalized body pain/)).toHaveLength(2);
    completeSetABase();
    expect(screen.queryByText(/You mentioned diarrhoea or vomiting/)).not.toBeInTheDocument();
    expect(screen.queryByText(/You mentioned a cough/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue to result/ })).toBeEnabled();
  });

  it("matches Journey 7: A7 reveals B1-B4 in the grey bridge and keeps Continue disabled", () => {
    render(<StepComplaintQuestions area="A" ageBand="18_to_49" encounterId="encounter-1" onComplete={vi.fn()} />);
    completeSetABase("yes");
    expect(screen.getByText(/You mentioned diarrhoea or vomiting/)).toBeInTheDocument();
    expect(screen.getByText("B1")).toBeInTheDocument();
    expect(screen.getByText("B4")).toBeInTheDocument();
    expect(screen.getAllByText("Required — choose an answer.")).toHaveLength(4);
    expect(screen.getByRole("button", { name: /Continue to result/ })).toBeDisabled();
  });

  it("matches Journeys 8 and 12: set E uses cough duration and weight-loss questions", () => {
    render(<StepComplaintQuestions area="E" ageBand="under_5" encounterId="encounter-1" onComplete={vi.fn()} />);
    expect(screen.getByText("cough E1")).toBeInTheDocument();
    expect(screen.getAllByText(/How long has the cough lasted/)).toHaveLength(2);
    expect(screen.getByRole("button", { name: /^2 weeks or more/ })).toBeInTheDocument();
    expect(screen.getAllByText(/Weight loss or night sweats/)).toHaveLength(2);
  });

  it("matches Journey 4: keeps C4 and omits C5 from the non-pregnant rash path", () => {
    render(
      <StepComplaintQuestions
        area="C"
        ageBand="18_to_49"
        encounterId="encounter-1"
        pregnancyStatus="not_pregnant"
        onComplete={vi.fn()}
      />,
    );

    expect(screen.getByText("C4")).toBeInTheDocument();
    expect(screen.queryByText("C5")).not.toBeInTheDocument();
  });

  it("matches Journey 5: omits C4 and C5 from the pregnant measles path", () => {
    render(
      <StepComplaintQuestions
        area="C"
        ageBand="18_to_49"
        encounterId="encounter-1"
        pregnancyStatus="pregnant"
        onComplete={vi.fn()}
      />,
    );

    answer("C2", /^Face or behind ears/);

    expect(screen.queryByText("C4")).not.toBeInTheDocument();
    expect(screen.queryByText("C5")).not.toBeInTheDocument();
  });

  it("keeps C4 on the pregnant mpox path because it still drives that referral", () => {
    render(
      <StepComplaintQuestions
        area="C"
        ageBand="18_to_49"
        encounterId="encounter-1"
        pregnancyStatus="pregnant"
        onComplete={vi.fn()}
      />,
    );

    answer("C2", /^Hands, face or genitals/);

    expect(screen.getByText("C4")).toBeInTheDocument();
    expect(screen.queryByText("C5")).not.toBeInTheDocument();
  });

  it("matches Journey 9: an 11-year-old sees F1 weak limb but not the newborn F3", () => {
    render(<StepComplaintQuestions area="F" ageBand="5_to_17" encounterId="encounter-1" onComplete={vi.fn()} />);
    expect(screen.getAllByRole("group")).toHaveLength(4);
    expect(screen.getByText("F1")).toBeInTheDocument();
    expect(screen.getAllByText(/Sudden weakness or floppy arm or leg/)).toHaveLength(2);
    expect(screen.queryByText("F3")).not.toBeInTheDocument();
    expect(screen.queryByText("F5")).not.toBeInTheDocument();
    expect(screen.queryByText("A1")).not.toBeInTheDocument();
    expect(within(screen.getAllByRole("group").at(-1)!).getByText("F6")).toBeInTheDocument();

    answer("F1", /^Yes/);
    answer("F2", /^No/);
    answer("F4", /^No/);

    expect(screen.queryByText("F5")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue to result/ })).toBeDisabled();
    answer("F6", /^No/);
    expect(screen.getByRole("button", { name: /Continue to result/ })).toBeEnabled();
  });

  it("shows F5 only when none of the Set F routes apply", () => {
    render(<StepComplaintQuestions area="F" ageBand="5_to_17" encounterId="encounter-1" onComplete={vi.fn()} />);
    answer("F1", /^No/);
    answer("F2", /^No/);
    answer("F4", /^No/);

    expect(screen.getByText("F5")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue to result/ })).toBeDisabled();
    expect(within(screen.getAllByRole("group").at(-1)!).getByText("F6")).toBeInTheDocument();
    answer("F5", /^Another problem/);
    expect(within(screen.getByText("F6").closest("fieldset")!).getByText("Required — choose an answer.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue to result/ })).toBeDisabled();
    answer("F6", /^Don't know/);
    expect(screen.getByRole("button", { name: /Continue to result/ })).toBeEnabled();
  });

  it("keeps F6 after the fever questions when F4 is Yes", () => {
    render(<StepComplaintQuestions area="F" ageBand="18_to_49" encounterId="encounter-1" onComplete={vi.fn()} />);
    answer("F4", /^Yes/);
    expect(screen.queryByText("F5")).not.toBeInTheDocument();
    expect(screen.getByText("A8")).toBeInTheDocument();
    expect(within(screen.getAllByRole("group").at(-1)!).getByText("F6")).toBeInTheDocument();
  });

  it("records a Yes to F6 as a reported cluster", async () => {
    const onComplete = vi.fn();
    render(<StepComplaintQuestions area="F" ageBand="18_to_49" encounterId="encounter-1" onComplete={onComplete} />);
    answer("F2", /^No/);
    answer("F4", /^No/);
    answer("F5", /^Another problem/);
    answer("F6", /^Yes/);
    fireEvent.click(screen.getByRole("button", { name: /Continue to result/ }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith("complaint_F", expect.objectContaining({ CLUSTER_REPORTED: "yes" })));
  });

  it("keeps a recorded F5 wound when an animal-bite answer later hides F5", async () => {
    const onComplete = vi.fn();
    render(<StepComplaintQuestions area="F" ageBand="18_to_49" encounterId="encounter-1" onComplete={onComplete} />);
    answer("F2", /^No/);
    answer("F4", /^No/);
    answer("F5", /^Injury or wound/);
    answer("F2", /^Yes/);
    expect(screen.queryByText("F5")).not.toBeInTheDocument();
    answer("F6", /^No/);
    fireEvent.click(screen.getByRole("button", { name: /Continue to result/ }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith("complaint_F", expect.objectContaining({ ANIMAL_BITE: "yes", OTHER_MAIN_PROBLEM: "injury_or_wound" })));
  });

  it("shows D4 without any instruction about glass", () => {
    render(<StepComplaintQuestions area="D" ageBand="18_to_49" encounterId="encounter-1" onComplete={vi.fn()} />);
    expect(screen.getAllByText("Purple or dark spots on the body?")).toHaveLength(2);
    expect(screen.queryByText(/glass/i)).not.toBeInTheDocument();
  });
});
