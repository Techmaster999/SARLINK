// @vitest-environment jsdom
/* Live dashboard refresh: a check-in or reassignment broadcast must refetch the
   grouped checked-in list, and API failures must not look like "nobody checked in". */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const realtime = vi.hoisted(() => ({
  handlers: { reassigned: null, checkIn: null },
  unsubscribeReassigned: vi.fn(),
  unsubscribeCheckIn: vi.fn(),
}));

vi.mock("../api/realtime", () => ({
  onVolunteerReassigned: vi.fn((handler) => {
    realtime.handlers.reassigned = handler;
    return realtime.unsubscribeReassigned;
  }),
  onCheckInUpdated: vi.fn((handler) => {
    realtime.handlers.checkIn = handler;
    return realtime.unsubscribeCheckIn;
  }),
}));

const checkInApi = vi.hoisted(() => ({
  fetchCheckedInVolunteers: vi.fn(),
}));

vi.mock("../api/checkIn", () => ({
  CHECKED_IN_ERROR_KINDS: {
    UNAUTHORIZED: "unauthorized",
    SERVER: "server",
    REQUEST: "request",
    NETWORK: "network",
  },
  fetchCheckedInVolunteers: checkInApi.fetchCheckedInVolunteers,
}));

vi.mock("../api/team", () => ({
  reassignVolunteerToTeam: vi.fn(),
}));

import Dashboard from "./Dashboard";

const teamGroup = (...names) => [
  {
    teamId: 101,
    teamName: "Team 101",
    volunteers: names.map((name, index) => ({
      checkInId: index + 1,
      volunteerId: 100 + index,
      name,
      badgeNumber: null,
    })),
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  realtime.handlers.reassigned = null;
  realtime.handlers.checkIn = null;
});

afterEach(cleanup);

describe("Dashboard live checked-in refresh", () => {
  it("refetches the grouped list after a volunteer checks in", async () => {
    checkInApi.fetchCheckedInVolunteers
      .mockResolvedValueOnce(teamGroup("Live Check-In One"))
      .mockResolvedValueOnce(teamGroup("Live Check-In One", "Live Check-In Two"));

    render(<Dashboard />);

    expect(await screen.findByText("Live Check-In One")).toBeDefined();
    expect(screen.queryByText("Live Check-In Two")).toBeNull();

    await waitFor(() =>
      expect(realtime.handlers.checkIn).toBeTypeOf("function"),
    );

    await act(async () => {
      realtime.handlers.checkIn({ incidentId: 1, action: "created" });
    });

    expect(await screen.findByText("Live Check-In Two")).toBeDefined();
    expect(checkInApi.fetchCheckedInVolunteers).toHaveBeenCalledTimes(2);
  });

  it("refetches the grouped list after a volunteer is reassigned", async () => {
    checkInApi.fetchCheckedInVolunteers.mockResolvedValue(
      teamGroup("Reassigned Volunteer"),
    );

    render(<Dashboard />);
    expect(await screen.findByText("Reassigned Volunteer")).toBeDefined();

    await waitFor(() =>
      expect(realtime.handlers.reassigned).toBeTypeOf("function"),
    );
    const callsBefore = checkInApi.fetchCheckedInVolunteers.mock.calls.length;

    await act(async () => {
      realtime.handlers.reassigned({
        incidentId: 1,
        volunteerId: 101,
        teamId: 102,
        previousTeamId: 101,
        status: "Assigned",
      });
    });

    await waitFor(() =>
      expect(checkInApi.fetchCheckedInVolunteers).toHaveBeenCalledTimes(
        callsBefore + 1,
      ),
    );
  });

  it("ignores live events for a different incident", async () => {
    checkInApi.fetchCheckedInVolunteers.mockResolvedValue(
      teamGroup("Incident One Volunteer"),
    );

    render(<Dashboard incidentId={1} />);
    expect(await screen.findByText("Incident One Volunteer")).toBeDefined();

    await waitFor(() =>
      expect(realtime.handlers.checkIn).toBeTypeOf("function"),
    );
    const callsBefore = checkInApi.fetchCheckedInVolunteers.mock.calls.length;

    await act(async () => {
      realtime.handlers.checkIn({ incidentId: 99, action: "created" });
    });

    expect(checkInApi.fetchCheckedInVolunteers).toHaveBeenCalledTimes(
      callsBefore,
    );
  });

  it("shows the sign-in prompt when the API denies access", async () => {
    checkInApi.fetchCheckedInVolunteers.mockRejectedValue(
      Object.assign(new Error("Unauthorized"), {
        kind: "unauthorized",
        status: 401,
      }),
    );

    render(<Dashboard />);

    expect(
      await screen.findByText(
        "Sign in as an IST or Sheriff account to see checked-in volunteers.",
      ),
    ).toBeDefined();
  });

  it("shows a server failure and retries it explicitly", async () => {
    checkInApi.fetchCheckedInVolunteers
      .mockRejectedValueOnce(
        Object.assign(new Error("The server couldn't load checked-in volunteers."), {
          kind: "server",
          status: 500,
        }),
      )
      .mockResolvedValueOnce(teamGroup("Recovered Volunteer"));

    render(<Dashboard />);

    expect(await screen.findByRole("alert")).toBeDefined();
    expect(
      screen.getByText("The server couldn't load checked-in volunteers."),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Recovered Volunteer")).toBeDefined();
  });

  it("unsubscribes from both live channels on unmount", async () => {
    checkInApi.fetchCheckedInVolunteers.mockResolvedValue(teamGroup("Volunteer"));

    const { unmount } = render(<Dashboard />);
    expect(await screen.findByText("Volunteer")).toBeDefined();

    unmount();

    expect(realtime.unsubscribeReassigned).toHaveBeenCalledTimes(1);
    expect(realtime.unsubscribeCheckIn).toHaveBeenCalledTimes(1);
  });
});
