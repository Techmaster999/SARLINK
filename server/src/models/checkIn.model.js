import { pool } from '../config/db.js';

/**
 * Retrieves a check-in record by ID along with any saved resource types.
 * Returns null if the check-in does not exist.
 */
export async function findCheckInById(checkInId, db = pool) {
  const { rows } = await db.query(
    `SELECT * FROM volunteer_check_ins WHERE id = $1`,
    [checkInId],
  );
  if (!rows[0]) return null;

  const checkIn = toCheckIn(rows[0]);
  const resourceResult = await db.query(
    `SELECT resource_type
       FROM volunteer_check_in_resources
      WHERE check_in_id = $1
      ORDER BY resource_type`,
    [checkInId],
  );
  checkIn.resources = Array.isArray(resourceResult?.rows)
    ? resourceResult.rows.map((r) => r.resource_type)
    : [];
  return checkIn;
}

/**
 * Finds an active (unclosed) check-in for the given volunteer, or null if none exists.
 */
export async function findActiveCheckInByVolunteerId(volunteerId, db = pool) {
  const { rows } = await db.query(
    `SELECT *
       FROM volunteer_check_ins
      WHERE volunteer_id = $1
        AND closed_at IS NULL
      ORDER BY checked_in_at DESC, id DESC
      LIMIT 1`,
    [volunteerId],
  );
  const row = rows[0];
  if (!row) return null;
  if (
    row.closed_at != null ||
    row.closedAt != null ||
    row.is_closed === true ||
    row.isClosed === true ||
    String(row.status ?? '').toLowerCase() === 'closed'
  ) {
    return null;
  }
  return toCheckIn(row);
}

/**
 * Inserts a new volunteer check-in record for an incident (including volunteer name and SAR badge number when provided).
 */
export async function insertVolunteerCheckIn(
  {
    volunteerId,
    incidentId,
    teamId = null,
    name = null,
    badgeNumber = null,
    arrivalTime = null,
    checkoutTime = null,
  },
  db = pool,
) {
  const { rows } = await db.query(
    `INSERT INTO volunteer_check_ins (
       volunteer_id,
       incident_id,
       team_id,
       volunteer_name,
       sar_badge_number,
       arrival_time,
       checkout_time
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      volunteerId,
      incidentId,
      teamId,
      name,
      badgeNumber,
      arrivalTime,
      checkoutTime,
    ],
  );
  return rows[0] ? toCheckIn(rows[0]) : null;
}

/**
 * Marks an existing check-in as closed so the volunteer can check into a future incident.
 */
export async function markCheckInClosed(checkInId, db = pool) {
  const { rows } = await db.query(
    `UPDATE volunteer_check_ins
        SET closed_at = COALESCE(closed_at, now())
      WHERE id = $1
      RETURNING *`,
    [checkInId],
  );
  return rows[0] ? toCheckIn(rows[0]) : null;
}

/**
 * Saves the team on the check-in. Returns the updated check-in, or null if the
 * check-in doesn't exist. The database rejects a team that doesn't exist or belongs
 * to a different incident (foreign key volunteer_check_ins_team_fkey).
 */
export async function saveCheckInTeam(checkInId, teamId, db = pool) {
  // Parameterized ($1, $2) — never build SQL by concatenating user input.
  const { rows } = await db.query(
    `UPDATE volunteer_check_ins
        SET team_id = $2, team_assigned_at = now()
      WHERE id = $1
      RETURNING *`,
    [checkInId, teamId],
  );
  return rows[0] ? toCheckIn(rows[0]) : null;
}

/**
 * Marks the check-in as submitted (only the first time). Returns { checkIn, locked },
 * where locked is false if it was already submitted, or null if the check-in doesn't exist.
 */
export async function markCheckInSubmitted(checkInId, db = pool) {
  const { rows } = await db.query(
    `UPDATE volunteer_check_ins
        SET submitted_at = now()
      WHERE id = $1 AND submitted_at IS NULL
      RETURNING *`,
    [checkInId],
  );
  if (rows[0]) return { checkIn: toCheckIn(rows[0]), locked: true };

  const existing = await db.query(`SELECT * FROM volunteer_check_ins WHERE id = $1`, [checkInId]);
  return existing.rows[0] ? { checkIn: toCheckIn(existing.rows[0]), locked: false } : null;
}

/**
 * Replaces the resources saved on a check-in, in one transaction. Each row carries the
 * check-in's volunteer and incident (the foreign key keeps them matching).
 * Returns null if the check-in doesn't exist, { locked: true } if it was already
 * submitted (nothing is changed), otherwise { checkInId, volunteerId, incidentId, resources }.
 */
export async function replaceCheckInResources(checkInId, resourceTypes, db = pool) {
  const hasConnect = typeof db?.connect === "function";
  const client = hasConnect ? await db.connect() : db;
  try {
    await client.query("BEGIN");

    // FOR UPDATE: a submit arriving at the same time waits until this save is done.
    const { rows: found } = await client.query(
      `SELECT id, volunteer_id, incident_id, submitted_at
         FROM volunteer_check_ins
        WHERE id = $1
        FOR UPDATE`,
      [checkInId],
    );
    const checkIn = found[0];
    if (!checkIn || checkIn.submitted_at != null) {
      await client.query("ROLLBACK");
      return checkIn ? { locked: true } : null;
    }

    await client.query(`DELETE FROM volunteer_check_in_resources WHERE check_in_id = $1`, [checkInId]);
    const { rows } = await client.query(
      `INSERT INTO volunteer_check_in_resources (check_in_id, volunteer_id, incident_id, resource_type)
       SELECT $1, $2, $3, unnest($4::text[])
       RETURNING resource_type`,
      [checkIn.id, checkIn.volunteer_id, checkIn.incident_id, resourceTypes],
    );

    await client.query("COMMIT");
    return {
      checkInId: Number(checkIn.id),
      volunteerId: Number(checkIn.volunteer_id),
      incidentId: Number(checkIn.incident_id),
      resources: rows.map((row) => row.resource_type),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    if (hasConnect && typeof client?.release === "function") {
      client.release();
    }
  }
}

// Database row (snake_case) → API shape (camelCase).
function toCheckIn(row) {
  return {
    id: Number(row.id),
    volunteerId: row.volunteer_id == null ? null : Number(row.volunteer_id),
    incidentId: Number(row.incident_id),
    name: row.volunteer_name ?? row.name ?? null,
    volunteerName: row.volunteer_name ?? row.name ?? null,
    badgeNumber: row.sar_badge_number ?? row.badge_number ?? null,
    sarBadgeNumber: row.sar_badge_number ?? row.badge_number ?? null,
    arrivalTime: row.arrival_time
      ? row.arrival_time instanceof Date
        ? row.arrival_time.toISOString()
        : String(row.arrival_time)
      : null,
    checkoutTime: row.checkout_time
      ? row.checkout_time instanceof Date
        ? row.checkout_time.toISOString()
        : String(row.checkout_time)
      : null,
    teamId: row.team_id == null ? null : Number(row.team_id),
    checkedInAt:
      row.checked_in_at instanceof Date
        ? row.checked_in_at.toISOString()
        : String(row.checked_in_at ?? new Date().toISOString()),
    teamAssignedAt: row.team_assigned_at ? row.team_assigned_at.toISOString() : null,
    submittedAt: row.submitted_at ? row.submitted_at.toISOString() : null,
    closedAt: row.closed_at
      ? row.closed_at instanceof Date
        ? row.closed_at.toISOString()
        : String(row.closed_at)
      : null,
    isClosed: row.closed_at != null,
    isLocked: row.submitted_at != null, // the check-in page should render read-only when true
  };
}

/**
 * DT-188: finds the volunteers actively checked in to the incident, with the team
 * each one was assigned (null until an IST account assigns one). A volunteer has
 * at most one active check-in (migration 009), so they can never appear under
 * more than one team. Grouping happens in checkInService.getCheckedInVolunteersByTeam.
 *
 * Returns null if the incident doesn't exist, or an array (possibly empty) if it does.
 */
export async function findCheckedInVolunteersByTeam(incidentId, db = pool) {
  // Parameterized ($1) — never build SQL by concatenating user input.
  // Starting from the incident means one query tells us both whether the incident
  // exists (no rows) and who is checked in (rows, possibly none).
  const { rows } = await db.query(
    `SELECT i.id                                AS incident_id,
            ci.id                               AS check_in_id,
            ci.volunteer_id                     AS volunteer_id,
            COALESCE(ci.volunteer_name, v.name) AS name,
            ci.sar_badge_number                 AS badge_number,
            t.id                                AS team_id,
            t.name                              AS team_name
       FROM incidents i
       LEFT JOIN volunteer_check_ins ci
              ON ci.incident_id = i.id
             AND ci.closed_at IS NULL
       LEFT JOIN volunteers v
              ON v.id = ci.volunteer_id
             AND v.incident_id = i.id
       LEFT JOIN teams t
              ON t.id = ci.team_id
             AND t.incident_id = i.id
      WHERE i.id = $1
      ORDER BY t.name ASC NULLS LAST, name ASC, ci.id ASC`,
    [incidentId],
  );

  if (rows.length === 0) return null;
  return rows.filter((row) => row.check_in_id != null).map(toCheckedInVolunteer);
}

// Database row (snake_case) → API shape (camelCase).
function toCheckedInVolunteer(row) {
  return {
    checkInId: Number(row.check_in_id),
    volunteerId: Number(row.volunteer_id),
    name: row.name,
    badgeNumber: row.badge_number ?? null,
    team: row.team_id == null ? null : { id: Number(row.team_id), name: row.team_name },
  };
}
