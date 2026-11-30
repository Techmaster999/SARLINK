// @vitest-environment jsdom
/* DT-196 — testAvailableResourceSelection: drives the real check-in wizard's
   resource step through the browser-side acceptance criteria: one resource,
   several resources, and no resources produce the right check-in payload.
   Server-side criteria (duplicates/invalid rejected, locked check-ins) run
   against the API in server/tests/api/checkInRoutes.test.js. */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CheckIn from "../../../app/src/pages/CheckIn";

// DT-175: pass the volunteer explicitly so the submit path skips auth lookup.
const VOLUNTEER = { name: "Test Volunteer", badgeNumber: "SAR-1" };

async function openResourceStep() {
  const onSubmitCheckIn = vi.fn();
  render(<CheckIn currentVolunteer={VOLUNTEER} onSubmitCheckIn={onSubmitCheckIn} />);
  // Step 1 requires an arrival choice and a hard-checkout answer (DT-174/DT-176);
  // handleNext awaits trigger(), so each advance must be awaited too. A team is
  // picked on step 2 because the DT-185 guard rejects submissions without one.
  fireEvent.click(screen.getByRole("button", { name: "15 min" }));
  fireEvent.click(screen.getByRole("button", { name: "No" }));
  fireEvent.click(screen.getByRole("button", { name: "Next" })); // step 1 -> 2
  await screen.findByText("STEP 2 OF 3");
  fireEvent.click(screen.getByLabelText("K9"));
  fireEvent.click(screen.getByRole("button", { name: "Next" })); // step 2 -> 3
  await screen.findByText("STEP 3 OF 3");
  return onSubmitCheckIn;
}

function pickVehicle(type, description) {
  const vehicleRegion = screen.getByRole("region", { name: "Vehicle" });
  fireEvent.click(within(vehicleRegion).getByRole("button", { name: "Yes" }));
  fireEvent.click(within(vehicleRegion).getByRole("button", { name: type }));
  fireEvent.change(within(vehicleRegion).getByLabelText("Make, colour or plate"), {
    target: { value: description },
  });
}

function pickDog(names, discipline) {
  const dogRegion = screen.getByRole("region", { name: "Dog" });
  fireEvent.click(within(dogRegion).getByRole("button", { name: "Yes" }));
  fireEvent.change(within(dogRegion).getByLabelText("Dog name(s)"), {
    target: { value: names },
  });
  fireEvent.click(within(dogRegion).getByRole("button", { name: discipline }));
}

async function submitAndCapturePayload(onSubmitCheckIn) {
  fireEvent.click(screen.getByRole("button", { name: "Review my details" }));
  await waitFor(() => expect(onSubmitCheckIn).toHaveBeenCalled());
  return onSubmitCheckIn.mock.calls[onSubmitCheckIn.mock.calls.length - 1][0];
}

/** AC: a check-in with equipment selected saves successfully. */
export async function runEquipmentOnlyScenario() {
  const onSubmitCheckIn = await openResourceStep();
  fireEvent.click(screen.getByRole("button", { name: "Radio" }));
  const payload = await submitAndCapturePayload(onSubmitCheckIn);
  return (
    JSON.stringify(payload.equipment) === JSON.stringify(["radio"]) &&
    payload.vehicle === null &&
    payload.dogs === null
  );
}

/** AC: a check-in with a vehicle selected saves successfully. */
export async function runVehicleOnlyScenario() {
  const onSubmitCheckIn = await openResourceStep();
  pickVehicle("ATV / UTV", "Blue truck");
  const payload = await submitAndCapturePayload(onSubmitCheckIn);
  return (
    JSON.stringify(payload.equipment) === JSON.stringify([]) &&
    payload.vehicle?.type === "atv" &&
    payload.vehicle?.description === "Blue truck" &&
    payload.dogs === null
  );
}

/** AC: a check-in with a dog selected saves successfully. */
export async function runDogOnlyScenario() {
  const onSubmitCheckIn = await openResourceStep();
  pickDog("Koda", "Area / air scent");
  const payload = await submitAndCapturePayload(onSubmitCheckIn);
  return (
    JSON.stringify(payload.equipment) === JSON.stringify([]) &&
    payload.vehicle === null &&
    payload.dogs?.names === "Koda" &&
    JSON.stringify(payload.dogs?.disciplines) === JSON.stringify(["area"])
  );
}

/** AC: a check-in with multiple resources saves successfully. */
export async function runMultipleResourcesScenario() {
  const onSubmitCheckIn = await openResourceStep();
  fireEvent.click(screen.getByRole("button", { name: "Radio" }));
  fireEvent.click(screen.getByRole("button", { name: "GPS unit" }));
  pickVehicle("4×4 truck / SUV", "SAR 4x4");
  pickDog("Koda", "Trailing");
  const payload = await submitAndCapturePayload(onSubmitCheckIn);
  return (
    JSON.stringify(payload.equipment) === JSON.stringify(["radio", "gps"]) &&
    payload.vehicle?.type === "4x4" &&
    payload.dogs?.names === "Koda" &&
    JSON.stringify(payload.dogs?.disciplines) === JSON.stringify(["trailing"])
  );
}

/** AC: a check-in with no resources behaves correctly. */
export async function runNoResourcesScenario() {
  const onSubmitCheckIn = await openResourceStep();
  const payload = await submitAndCapturePayload(onSubmitCheckIn);
  return (
    JSON.stringify(payload.equipment) === JSON.stringify([]) &&
    payload.equipmentOther === null &&
    payload.vehicle === null &&
    payload.dogs === null
  );
}

/** DT-196 — runs every browser-side resource acceptance criterion. */
export async function testAvailableResourceSelection() {
  const results = [];
  const scenarios = [
    ["A check-in with equipment selected saves successfully", runEquipmentOnlyScenario],
    ["A check-in with a vehicle selected saves successfully", runVehicleOnlyScenario],
    ["A check-in with a dog selected saves successfully", runDogOnlyScenario],
    ["A check-in with multiple resources saves successfully", runMultipleResourcesScenario],
    ["A check-in with no resources behaves correctly", runNoResourcesScenario],
  ];
  for (const [ac, scenario] of scenarios) {
    results.push({ ac, ok: await scenario() });
    cleanup();
  }
  return results;
}

describe("DT-196 testAvailableResourceSelection — check-in resources (browser)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("a check-in with equipment selected saves successfully", async () => {
    expect(await runEquipmentOnlyScenario()).toBe(true);
  });

  it("a check-in with a vehicle selected saves successfully", async () => {
    expect(await runVehicleOnlyScenario()).toBe(true);
  });

  it("a check-in with a dog selected saves successfully", async () => {
    expect(await runDogOnlyScenario()).toBe(true);
  });

  it("a check-in with multiple resources saves successfully", async () => {
    expect(await runMultipleResourcesScenario()).toBe(true);
  });

  it("a check-in with no resources behaves correctly", async () => {
    expect(await runNoResourcesScenario()).toBe(true);
  });
});
