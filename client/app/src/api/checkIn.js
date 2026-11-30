import { api } from "./client";

/**
 * DT-188: volunteers actively checked in to the incident, grouped by their team
 * assignment (GET /api/incidents/:incidentId/checked-in-volunteers).
 *
 * The endpoint is IST/Sheriff only. The API server doesn't load sessions yet
 * (see the requireRole TODO), so while that's true a 401 comes back and the
 * dashboard simply shows its empty state instead of an error.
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
  } catch {
    return [];
  }
}
