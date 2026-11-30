// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CheckIn from "./CheckIn";

// DT-175: pass the volunteer explicitly so the submit path skips auth lookup.
const VOLUNTEER = { name: "Test Volunteer", badgeNumber: "SAR-1" };

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

describe("DT-182: Check-in arrival submission validation", () => {
  it("rejects a check-in without an arrival time", async () => {
    render(<CheckIn currentVolunteer={VOLUNTEER} />);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(
      await screen.findByText("Tell us when you expect to arrive."),
    ).toBeTruthy();

    expect(
      screen.getByRole("heading", { name: "Arrival time" }),
    ).toBeTruthy();
  });
});

function renderWizard() {
  const onSubmitCheckIn = vi.fn();
  render(<CheckIn currentVolunteer={VOLUNTEER} onSubmitCheckIn={onSubmitCheckIn} />);
  return { onSubmitCheckIn };
}

// Step 1 now requires an arrival choice and a hard-checkout answer (DT-174/DT-176).
async function advanceToStep2() {
  fireEvent.click(screen.getByRole("button", { name: "15 min" }));
  fireEvent.click(screen.getByRole("button", { name: "No" }));
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("STEP 2 OF 3");
}

describe("CheckIn wizard (DT-185)", () => {

  it("blocks submit without a team and returns to the team step", async () => {
    const { onSubmitCheckIn } = renderWizard();

    await advanceToStep2();
    fireEvent.click(screen.getByRole("button", { name: "Next" })); // step 2 -> 3
    fireEvent.click(screen.getByRole("button", { name: "Review my details" }));

    // The team field unmounts on step 3, so the wizard must bounce back
    // and show the error instead of accepting the check-in.
    expect(await screen.findByText("STEP 2 OF 3")).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe("Choose a team.");
    expect(onSubmitCheckIn).not.toHaveBeenCalled();
  });

  it("submits the check-in with exactly one team assignment", async () => {
    const { onSubmitCheckIn } = renderWizard();

    await advanceToStep2();
    fireEvent.click(screen.getByLabelText("K9"));
    fireEvent.click(screen.getByRole("button", { name: "Next" })); // step 2 -> 3
    fireEvent.click(screen.getByRole("button", { name: "Review my details" }));

    await waitFor(() => {
      expect(onSubmitCheckIn).toHaveBeenCalledWith(
        expect.objectContaining({
          team: "k9",
          name: "Test Volunteer",
          badgeNumber: "SAR-1",
        }),
      );
    });
  });
});
