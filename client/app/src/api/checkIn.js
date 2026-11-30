import { api } from "./client";

export const CHECKED_IN_ERROR_KINDS = Object.freeze({
  UNAUTHORIZED: "unauthorized",
  SERVER: "server",
  REQUEST: "request",
  NETWORK: "network",
});

/**
 * Raised when the checked-in-volunteers endpoint cannot be read. `kind` lets the
 * dashboard tell a signed-out/denied request apart from a server or network
 * failure, so a real outage is never rendered as "nobody is checked in".
 */
export class CheckedInVolunteersError extends Error {
  constructor(message, { kind = CHECKED_IN_ERROR_KINDS.REQUEST, status = null, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "CheckedInVolunteersError";
    this.kind = kind;
    this.status = status;
  }
}

/**
 * DT-188: volunteers actively checked in to the incident, grouped by their team
 * assignment (GET /api/incidents/:incidentId/checked-in-volunteers).
 *
 * Resolves to an array — an empty array is a valid "nobody is checked in yet".
 * Rejects with a CheckedInVolunteersError when the request fails:
 *   - kind "unauthorized" for 401/403 (the caller should prompt for an IST login)
 *   - kind "server" for 5xx responses
 *   - kind "request" for other HTTP failures (e.g. 404)
 *   - kind "network" when no response was received (offline, timeout, DNS)
 *
 * @returns {Promise<Array<{ teamId: number|null, teamName: string,
 *   volunteers: Array<{ checkInId: number, volunteerId: number, name: string,
 *   badgeNumber: string|null }> }>>}
 */
export async function fetchCheckedInVolunteers(incidentId = 1) {
  try {
    const { data } = await api.get(
      `/incidents/${encodeURIComponent(incidentId)}/checked-in-volunteers`,
    );
    return Array.isArray(data) ? data : [];
  } catch (error) {
    throw toCheckedInVolunteersError(error);
  }
}

function toCheckedInVolunteersError(error) {
  const status = Number(error?.response?.status) || null;

  if (status === 401 || status === 403) {
    return new CheckedInVolunteersError(
      "Sign in as an IST or Sheriff account to see checked-in volunteers.",
      { kind: CHECKED_IN_ERROR_KINDS.UNAUTHORIZED, status, cause: error },
    );
  }

  if (status != null && status >= 500) {
    return new CheckedInVolunteersError(
      "The server couldn't load checked-in volunteers.",
      { kind: CHECKED_IN_ERROR_KINDS.SERVER, status, cause: error },
    );
  }

  if (status != null) {
    return new CheckedInVolunteersError(
      "Couldn't load checked-in volunteers for this incident.",
      { kind: CHECKED_IN_ERROR_KINDS.REQUEST, status, cause: error },
    );
  }

  return new CheckedInVolunteersError(
    "Couldn't reach the server to load checked-in volunteers.",
    { kind: CHECKED_IN_ERROR_KINDS.NETWORK, cause: error },
  );
}
