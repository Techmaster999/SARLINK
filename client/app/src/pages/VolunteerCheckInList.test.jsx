// @vitest-environment jsdom
/* DT-188 — VolunteerCheckInList: checked-in volunteers grouped by team,
   shown to Incident Commanders on the dashboard. */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import VolunteerCheckInList from "./VolunteerCheckInList";

const GROUPS = [
  {
    teamId: 7,
    teamName: "Team A1",
    volunteers: [
      { checkInId: 1, volunteerId: 11, name: "Handler Lisa Grant", badgeNumber: "SAR-104" },
      { checkInId: 2, volunteerId: 12, name: "SAR. Marcus Greene", badgeNumber: null },
    ],
  },
  {
    teamId: null,
    teamName: "Awaiting team assignment",
    volunteers: [{ checkInId: 3, volunteerId: 13, name: "Volunteer B", badgeNumber: "SAR-205" }],
  },
];

describe("VolunteerCheckInList (DT-188)", () => {
  afterEach(cleanup);

  it("shows each volunteer under their assigned team with their badge", () => {
    render(<VolunteerCheckInList groups={GROUPS} />);

    expect(screen.getByText("3 checked in")).toBeDefined();
    const teamGroup = screen.getByRole("group", { name: "Team A1" });
    expect(within(teamGroup).getByText("Handler Lisa Grant")).toBeDefined();
    expect(within(teamGroup).getByText("SAR-104")).toBeDefined();
    expect(within(teamGroup).getByText("SAR. Marcus Greene")).toBeDefined();
  });

  it("shows volunteers with no team in the awaiting-assignment group", () => {
    render(<VolunteerCheckInList groups={GROUPS} />);
    const waiting = screen.getByRole("group", { name: "Awaiting team assignment" });
    expect(within(waiting).getByText("Volunteer B")).toBeDefined();
  });

  it("never repeats a volunteer across groups", () => {
    render(<VolunteerCheckInList groups={GROUPS} />);
    expect(screen.getAllByText("Handler Lisa Grant")).toHaveLength(1);
  });

  it("shows an empty state when nobody has checked in", () => {
    render(<VolunteerCheckInList groups={[]} />);
    expect(screen.getByText("No checked-in volunteers yet.")).toBeDefined();
    expect(screen.getByText("0 checked in")).toBeDefined();
  });
});
