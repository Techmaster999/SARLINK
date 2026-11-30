import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import {
  CHECKED_IN_ERROR_KINDS,
  CheckedInVolunteersError,
  fetchCheckedInVolunteers,
} from "./checkIn";

const GROUPS = [
  {
    teamId: 7,
    teamName: "Team A1",
    volunteers: [
      { checkInId: 1, volunteerId: 11, name: "Handler Lisa Grant", badgeNumber: "SAR-104" },
    ],
  },
];

const httpError = (status) =>
  Object.assign(new Error(`Request failed with status ${status}`), {
    response: { status, data: {} },
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("fetchCheckedInVolunteers", () => {
  it("returns the grouped volunteers from the incident endpoint", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: GROUPS });

    await expect(fetchCheckedInVolunteers(42)).resolves.toBe(GROUPS);
    expect(get).toHaveBeenCalledWith("/incidents/42/checked-in-volunteers");
  });

  it("treats a valid empty list as success, not an error", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: [] });
    await expect(fetchCheckedInVolunteers(1)).resolves.toEqual([]);
  });

  it("treats a non-array payload as an empty list", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: null });
    await expect(fetchCheckedInVolunteers(1)).resolves.toEqual([]);
  });

  it.each([401, 403])(
    "distinguishes a %i authorization failure from an empty list",
    async (status) => {
      vi.spyOn(api, "get").mockRejectedValue(httpError(status));

      const error = await fetchCheckedInVolunteers(1).catch((raised) => raised);

      expect(error).toBeInstanceOf(CheckedInVolunteersError);
      expect(error).toMatchObject({
        kind: CHECKED_IN_ERROR_KINDS.UNAUTHORIZED,
        status,
      });
      expect(error.message).toMatch(/Sign in as an IST or Sheriff/);
    },
  );

  it("reports server failures instead of hiding them", async () => {
    vi.spyOn(api, "get").mockRejectedValue(httpError(500));

    const error = await fetchCheckedInVolunteers(1).catch((raised) => raised);

    expect(error).toBeInstanceOf(CheckedInVolunteersError);
    expect(error).toMatchObject({
      kind: CHECKED_IN_ERROR_KINDS.SERVER,
      status: 500,
    });
  });

  it("reports other request failures with their status", async () => {
    vi.spyOn(api, "get").mockRejectedValue(httpError(404));

    const error = await fetchCheckedInVolunteers(1).catch((raised) => raised);

    expect(error).toMatchObject({
      kind: CHECKED_IN_ERROR_KINDS.REQUEST,
      status: 404,
    });
  });

  it("reports network failures when no response was received", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Network Error"));

    const error = await fetchCheckedInVolunteers(1).catch((raised) => raised);

    expect(error).toMatchObject({
      kind: CHECKED_IN_ERROR_KINDS.NETWORK,
      status: null,
    });
    expect(error.message).toMatch(/Couldn't reach the server/);
  });
});
