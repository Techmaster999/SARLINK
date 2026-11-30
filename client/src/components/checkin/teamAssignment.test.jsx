// @vitest-environment jsdom
/* DT-189 — testTeamAssignmentSelection: drives the real check-in wizard through
   the browser-side team-assignment acceptance criteria: a valid team assignment
   succeeds, a missing one is rejected, and a volunteer cannot select multiple
   teams. The server-side criteria (other incident / nonexistent team) run
   against the check-in API in server/tests/api/checkInRoutes.test.js, and the
   "appears correctly to Incident Commanders" criterion belongs to DT-188. */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CheckIn from "../../../app/src/pages/CheckIn";

// DT-175: pass the volunteer explicitly so the submit path skips auth lookup.
const VOLUNTEER = { name: "Test Volunteer", badgeNumber: "SAR-1" };

function renderWizard() {
  const onSubmitCheckIn = vi.fn();
  render(<CheckIn currentVolunteer={VOLUNTEER} onSubmitCheckIn={onSubmitCheckIn} />);
  return onSubmitCheckIn;
}

// Step 1 now requires an arrival choice and a hard-checkout answer (DT-174/DT-176).
async function advanceToStep2() {
  fireEvent.click(screen.getByRole("button", { name: "15 min" }));
  fireEvent.click(screen.getByRole("button", { name: "No" }));
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("STEP 2 OF 3");
}

/** AC: a check-in with a valid team assignment succeeds. */
export async function runValidAssignmentScenario() {
  const onSubmitCheckIn = renderWizard();
  await advanceToStep2();
  fireEvent.click(screen.getByLabelText("K9"));
  fireEvent.click(screen.getByRole("button", { name: "Next" })); // step 2 -> 3
  fireEvent.click(screen.getByRole("button", { name: "Review my details" }));
  let ok = false;
  await waitFor(() => {
    ok = onSubmitCheckIn.mock.calls.some(([payload]) => payload?.team === "k9");
    expect(ok).toBe(true);
  });
  return ok;
}

/** AC: a check-in without a team assignment is rejected. */
export async function runMissingAssignmentScenario() {
  const onSubmitCheckIn = renderWizard();
  await advanceToStep2();
  fireEvent.click(screen.getByRole("button", { name: "Next" })); // step 2 -> 3, no team
  fireEvent.click(screen.getByRole("button", { name: "Review my details" }));
  const bounced = (await screen.findByText("STEP 2 OF 3")) !== null;
  const alertShown = screen.queryByRole("alert")?.textContent === "Choose a team.";
  return bounced && alertShown && onSubmitCheckIn.mock.calls.length === 0;
}

/** AC: a volunteer cannot select multiple teams. */
export async function runSingleTeamScenario() {
  renderWizard();
  await advanceToStep2();
  fireEvent.click(screen.getByLabelText("K9"));
  fireEvent.click(screen.getByLabelText("Ground Searcher 1"));
  const checked = [...document.querySelectorAll('input[type="radio"]')].filter((r) => r.checked);
  return checked.length === 1 && checked[0].id === "team-gs1";
}

/** DT-189 — runs every browser-side team-assignment acceptance criterion. */
export async function testTeamAssignmentSelection() {
  const results = [];
  results.push({
    ac: "A check-in with a valid team assignment succeeds",
    ok: await runValidAssignmentScenario(),
  });
  cleanup();
  results.push({
    ac: "A check-in without a team assignment is rejected",
    ok: await runMissingAssignmentScenario(),
  });
  cleanup();
  results.push({
    ac: "A volunteer cannot select multiple teams",
    ok: await runSingleTeamScenario(),
  });
  return results;
}

describe("DT-189 testTeamAssignmentSelection — check-in team assignment (browser)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("a check-in with a valid team assignment succeeds", async () => {
    expect(await runValidAssignmentScenario()).toBe(true);
  });

  it("a check-in without a team assignment is rejected", async () => {
    expect(await runMissingAssignmentScenario()).toBe(true);
  });

  it("a volunteer cannot select multiple teams", async () => {
    expect(await runSingleTeamScenario()).toBe(true);
  });
});
