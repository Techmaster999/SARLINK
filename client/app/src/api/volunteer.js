import { api } from "./client";
import { fetchTeams } from "./team";
import { formatEta, getEtaStatus } from "../pages/EtaDisplay";

/**
 * Gets the team assignments available for the incident: the incident's teams
 * (GET /api/teams?incidentId=…). Pass an option's `id` as `teamId` to submitCheckIn.
 *
 * @param {number|string} incidentId
 * @returns {Promise<Array<{ id: number, label: string, color: string|null }>>}
 * @throws {Error} With a readable `message`, plus `status` when available.
 */
export async function fetchTeamAssignments(incidentId) {
  try {
    const teams = await fetchTeams(incidentId);
    return teams.map((team) => ({
      id: Number(team.id),
      label: team.name,
      color: team.color ?? null,
    }));
  } catch (err) {
    throw toFriendlyError(err, "Couldn't load the team assignments.");
  }
}

/**
 * Saves a volunteer's check-in to the selected incident through POST /api/check-ins
 * (volunteer_check_ins). The server attaches the signed-in volunteer's name and
 * badge number and rejects a second active check-in with 409.
 *
 * @param {number|string} incidentId
 * @param {{ teamId?: number|null, arrivalTime?: string|null, checkoutTime?: string|null,
 *   volunteerId?: number|null }} checkIn
 * @returns {Promise<{ message: string, checkIn: object }>} `message` is the confirmation
 *   to show after a successful check-in; `checkIn` is the saved record from the server.
 * @throws {Error} With a readable `message` starting "Couldn't check in", plus `status`
 *   and `fieldErrors` when available.
 */
export async function submitCheckIn(
  incidentId,
  { teamId = null, arrivalTime = null, checkoutTime = null, volunteerId } = {},
) {
  const body = { incidentId: Number(incidentId), teamId, arrivalTime, checkoutTime };
  if (volunteerId != null) body.volunteerId = volunteerId;

  try {
    const { data } = await api.post("/check-ins", body);
    const who = data?.name ? `${data.name}, you're` : "You're";
    return { message: `${who} checked in.`, checkIn: data };
  } catch (err) {
    throw toFriendlyError(err, "Couldn't check in.");
  }
}

/**
 * Gets the volunteers heading to the incident, in the shape the dashboard's
 * Incoming Volunteers panel expects. `role` shows the volunteer's team assignment
 * from their check-in ("Unassigned" until one is saved).
 *
 * @param {number|string} incidentId
 * @returns {Promise<Array<{ id: number, name: string, organization: string, role: string,
 *   assignedTeam: object|null, requestedTeam: object|null, resources: string[],
 *   status: 'en-route'|'delayed', eta: string, etaMinutes: number|null }>>}
 */
export async function fetchIncomingVolunteers(incidentId) {
  try {
    const { data } = await api.get(
      `/incidents/${encodeURIComponent(incidentId)}/incoming-volunteers`,
    );
    const now = new Date();
    return (Array.isArray(data) ? data : []).map((volunteer) => {
      const etaMs = volunteer.eta ? new Date(volunteer.eta).getTime() - now.getTime() : null;
      return {
        id: volunteer.id,
        name: volunteer.name,
        organization: "",
        role: volunteer.assignedTeam?.name ?? "Unassigned",
        assignedTeam: volunteer.assignedTeam ?? null,
        requestedTeam: volunteer.requestedTeam ?? null,
        resources: [],
        status: volunteer.eta && getEtaStatus(volunteer.eta, now) === "overdue" ? "delayed" : "en-route",
        eta: volunteer.eta ? formatEta(volunteer.eta, now) : "",
        etaMinutes: etaMs == null || Number.isNaN(etaMs) ? null : Math.max(0, Math.round(etaMs / 60000)),
      };
    });
  } catch (err) {
    throw toFriendlyError(err, "Couldn't load the incoming volunteers.");
  }
}

function toFriendlyError(err, base) {
  // Server answered with an error status (400, 401, 404, 409, 500…)
  if (err.response) {
    const { status, data } = err.response;
    // 5xx messages are generic server text, so just show the base message.
    const detail = status < 500 && data?.message && data.message !== base ? ` ${data.message}` : "";
    const friendly = new Error(`${base}${detail}`);
    friendly.status = status;
    friendly.fieldErrors = data?.errors;
    return friendly;
  }
  // No response: server down, wrong URL, offline, or timed out
  return new Error(`${base} Couldn't reach the server. Check your connection and try again.`);
}
