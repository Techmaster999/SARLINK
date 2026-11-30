// @vitest-environment jsdom
/* DT-188 — VolunteerCheckInList: checked-in volunteers grouped by team,
   shown to Incident Commanders on the dashboard. */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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

const volunteer = (checkInId, name, volunteerId = checkInId) => ({
  checkInId,
  volunteerId,
  name,
  badgeNumber: null,
});

const duplicateKeyWarnings = (spy) =>
  spy.mock.calls.filter((args) =>
    args.some(
      (arg) => typeof arg === "string" && arg.includes("same key"),
    ),
  );

describe("VolunteerCheckInList (DT-188)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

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

  it("merges duplicate team ids so group keys stay unique", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <VolunteerCheckInList
        groups={[
          {
            teamId: 7,
            teamName: "Team A1",
            volunteers: [volunteer(1, "First Volunteer")],
          },
          {
            teamId: "7",
            teamName: "Team A1",
            volunteers: [volunteer(2, "Second Volunteer")],
          },
        ]}
      />,
    );

    expect(screen.getByText("2 checked in")).toBeDefined();
    expect(screen.getAllByRole("group")).toHaveLength(1);
    const team = screen.getByRole("group", { name: "Team A1" });
    expect(within(team).getByText("First Volunteer")).toBeDefined();
    expect(within(team).getByText("Second Volunteer")).toBeDefined();
    expect(duplicateKeyWarnings(errorSpy)).toEqual([]);
  });

  it("keeps unassigned and a real team named 'unassigned' separate", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <VolunteerCheckInList
        groups={[
          {
            teamId: null,
            teamName: "Awaiting team assignment",
            volunteers: [volunteer(1, "Unassigned Volunteer")],
          },
          {
            teamId: "unassigned",
            teamName: "Named Team",
            volunteers: [volunteer(2, "Named Team Volunteer")],
          },
        ]}
      />,
    );

    expect(screen.getAllByRole("group")).toHaveLength(2);
    expect(
      screen.getByRole("group", { name: "Awaiting team assignment" }),
    ).toBeDefined();
    expect(screen.getByRole("group", { name: "Named Team" })).toBeDefined();
    expect(duplicateKeyWarnings(errorSpy)).toEqual([]);
  });

  it("shows a repeated volunteer only once", () => {
    render(
      <VolunteerCheckInList
        groups={[
          {
            teamId: 7,
            teamName: "Team A1",
            volunteers: [volunteer(1, "Repeated Volunteer")],
          },
          {
            teamId: 8,
            teamName: "Team B1",
            volunteers: [volunteer(1, "Repeated Volunteer")],
          },
        ]}
      />,
    );

    expect(screen.getByText("1 checked in")).toBeDefined();
    expect(screen.getAllByText("Repeated Volunteer")).toHaveLength(1);
  });

  it("renders malformed groups and missing volunteer fields safely", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <VolunteerCheckInList
        groups={[
          null,
          { teamId: 8 },
          { teamId: null, volunteers: "not-an-array" },
          {
            teamId: 9,
            volunteers: [{}, "Named Volunteer", null, { name: "   " }],
          },
        ]}
      />,
    );

    expect(screen.getByText("3 checked in")).toBeDefined();
    expect(screen.getAllByText("Unnamed volunteer")).toHaveLength(2);
    expect(screen.getByText("Named Volunteer")).toBeDefined();
    expect(screen.getByRole("group", { name: "Team 9" })).toBeDefined();
    expect(duplicateKeyWarnings(errorSpy)).toEqual([]);
  });

  it("handles a non-array groups payload like an empty list", () => {
    render(<VolunteerCheckInList groups={null} />);
    expect(screen.getByText("No checked-in volunteers yet.")).toBeDefined();
  });

  it("shows a sign-in prompt for unauthorized responses", () => {
    render(<VolunteerCheckInList groups={[]} status="unauthorized" />);
    expect(
      screen.getByText(
        "Sign in as an IST or Sheriff account to see checked-in volunteers.",
      ),
    ).toBeDefined();
  });

  it("shows a retryable error for server failures", () => {
    const onRetry = vi.fn();

    render(
      <VolunteerCheckInList
        groups={[]}
        status="error"
        error="The server couldn't load checked-in volunteers."
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole("alert").textContent).toContain(
      "The server couldn't load checked-in volunteers.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
