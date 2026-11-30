/* DT-188: checked-in volunteers grouped by team, shown to Incident Commanders.
 * Presentational only — the dashboard fetches the groups (see api/checkIn.js).
 * The API is the source of truth, but invalid or duplicate groups must never
 * produce duplicate React keys or crash the dashboard. */
import "./VolunteerCheckInList.css";

const UNASSIGNED_LABEL = "Awaiting team assignment";

function cleanText(value) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function normalizeId(value) {
  if (value === null || value === undefined || typeof value === "object") {
    return null;
  }
  const text = String(value).trim();
  if (!text) return null;
  const lowered = text.toLowerCase();
  return lowered === "null" || lowered === "undefined" ? null : text;
}

function fallbackTeamName(teamId) {
  return teamId === null ? UNASSIGNED_LABEL : `Team ${teamId}`;
}

/**
 * Makes API group data safe to render:
 *   - merges groups that share a teamId (and all unassigned groups)
 *   - gives every group and volunteer a stable, unique React key
 *   - drops malformed entries instead of throwing
 *   - shows each volunteer once, even if the API repeats them across groups
 */
export function normalizeCheckedInGroups(groups) {
  const source = Array.isArray(groups) ? groups : [];
  const byTeam = new Map();
  const seenVolunteers = new Set();
  let anonymousSequence = 0;

  for (const group of source) {
    if (!group || typeof group !== "object" || Array.isArray(group)) continue;

    const teamId = normalizeId(group.teamId ?? group.team?.id);
    const preferredName =
      cleanText(group.teamName) || cleanText(group.team?.name);

    let key = teamId === null ? "team:unassigned" : `team:${teamId}`;
    let entry = byTeam.get(key);

    // A real team whose id is literally "unassigned" must not collide with
    // the null bucket above.
    if (entry && entry.teamId !== teamId) {
      let suffix = 2;
      let candidate = `${key}#${suffix}`;
      while (byTeam.has(candidate)) {
        suffix += 1;
        candidate = `${key}#${suffix}`;
      }
      key = candidate;
      entry = undefined;
    }

    if (!entry) {
      entry = {
        key,
        teamId,
        teamName: preferredName || fallbackTeamName(teamId),
        volunteers: [],
      };
      byTeam.set(key, entry);
    } else if (preferredName && entry.teamName === fallbackTeamName(teamId)) {
      entry.teamName = preferredName;
    }

    const volunteers = Array.isArray(group.volunteers) ? group.volunteers : [];
    for (const volunteer of volunteers) {
      const normalized = normalizeVolunteer(
        volunteer,
        entry.key,
        anonymousSequence,
      );
      if (!normalized) continue;

      const identities = [];
      if (normalized.checkInId !== null) {
        identities.push(`check-in:${normalized.checkInId}`);
      }
      if (normalized.volunteerId !== null) {
        identities.push(`volunteer:${normalized.volunteerId}`);
      }
      if (identities.some((identity) => seenVolunteers.has(identity))) {
        continue;
      }
      identities.forEach((identity) => seenVolunteers.add(identity));

      if (normalized.key.startsWith("anonymous:")) anonymousSequence += 1;
      entry.volunteers.push(normalized);
    }
  }

  return [...byTeam.values()].filter((group) => group.volunteers.length > 0);
}

function normalizeVolunteer(volunteer, groupKey, anonymousIndex) {
  if (typeof volunteer === "string") {
    const name = cleanText(volunteer);
    return name
      ? {
          key: `anonymous:${groupKey}:${anonymousIndex}`,
          checkInId: null,
          volunteerId: null,
          name,
          badgeNumber: null,
        }
      : null;
  }

  if (!volunteer || typeof volunteer !== "object" || Array.isArray(volunteer)) {
    return null;
  }

  const checkInId = normalizeId(volunteer.checkInId ?? volunteer.check_in_id);
  const volunteerId = normalizeId(
    volunteer.volunteerId ?? volunteer.volunteer_id ?? volunteer.id,
  );
  const name =
    cleanText(volunteer.name) ||
    cleanText(volunteer.volunteerName) ||
    cleanText(volunteer.volunteer_name) ||
    "Unnamed volunteer";
  const badgeNumber =
    cleanText(volunteer.badgeNumber) ||
    cleanText(volunteer.badge_number) ||
    cleanText(volunteer.sarBadgeNumber) ||
    cleanText(volunteer.sar_badge_number);

  const key =
    checkInId !== null
      ? `check-in:${checkInId}`
      : volunteerId !== null
        ? `volunteer:${volunteerId}`
        : `anonymous:${groupKey}:${anonymousIndex}`;

  return {
    key,
    checkInId,
    volunteerId,
    name,
    badgeNumber: badgeNumber || null,
  };
}

export default function VolunteerCheckInList({
  groups = [],
  status = "ready",
  error = null,
  onRetry,
}) {
  const safeGroups = normalizeCheckedInGroups(groups);
  const total = safeGroups.reduce(
    (sum, group) => sum + group.volunteers.length,
    0,
  );
  const isLoading = status === "loading" && total === 0;
  const isUnauthorized = status === "unauthorized";
  const hasError = status === "error";

  return (
    <section className="sar-checked-in" aria-label="Checked-in Volunteers">
      <header className="sar-checked-in__head">
        <h2 className="sar-checked-in__title">Checked-in Volunteers</h2>
        <span className="sar-checked-in__summary">
          {isLoading ? "Loading…" : `${total} checked in`}
        </span>
      </header>

      {hasError ? (
        <div className="sar-checked-in__error" role="alert">
          <p>{error || "Couldn't load checked-in volunteers."}</p>
          {typeof onRetry === "function" ? (
            <button
              type="button"
              className="sar-checked-in__retry"
              onClick={onRetry}
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : null}

      {isLoading ? (
        <p className="sar-checked-in__empty">Loading checked-in volunteers…</p>
      ) : isUnauthorized && total === 0 ? (
        <p className="sar-checked-in__empty">
          Sign in as an IST or Sheriff account to see checked-in volunteers.
        </p>
      ) : total === 0 ? (
        <p className="sar-checked-in__empty">No checked-in volunteers yet.</p>
      ) : (
        <div className="sar-checked-in__groups">
          {safeGroups.map((group) => (
            <div
              className="sar-checked-in__group"
              key={group.key}
              role="group"
              aria-label={group.teamName}
            >
              <h3 className="sar-checked-in__team">{group.teamName}</h3>
              <ul className="sar-checked-in__list">
                {group.volunteers.map((volunteer) => (
                  <li className="sar-checked-in__row" key={volunteer.key}>
                    <span className="sar-checked-in__name">
                      {volunteer.name}
                    </span>
                    {volunteer.badgeNumber ? (
                      <span className="sar-checked-in__badge">
                        {volunteer.badgeNumber}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
