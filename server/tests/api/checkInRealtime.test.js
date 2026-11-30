// @vitest-environment node
/* Live dashboard updates: the API announces check-in/reassignment changes so
   the dashboard can refetch the grouped checked-in list without a page reload. */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "../../src/config/db.js";
import { EVENTS } from "../../src/realtime/socket.js";
import {
  assignVolunteerToTeam,
  closeVolunteerCheckIn,
  createVolunteerCheckIn,
  getCheckedInVolunteersByTeam,
} from "../../src/services/checkInService.js";
import { reassignVolunteerToTeam } from "../../src/services/teamService.js";
import {
  applyMigrations,
  ensureTestDatabase,
  resetTestSchema,
  seedCheckInFixtures,
  truncateCheckInTables,
} from "../helpers/testDb.js";

let ids;

beforeAll(async () => {
  await ensureTestDatabase();
  await resetTestSchema(pool);
  await applyMigrations(pool);
});

beforeEach(async () => {
  await truncateCheckInTables(pool);
  ids = await seedCheckInFixtures(pool);
});

afterAll(async () => {
  await pool.end();
});

describe("live check-in dashboard events", () => {
  it("announces a new check-in with the incident and volunteer", async () => {
    const { rows } = await pool.query(
      `INSERT INTO volunteers (incident_id, name) VALUES ($1, $2) RETURNING id`,
      [ids.incidentA, "Live Volunteer"],
    );
    const volunteerId = Number(rows[0].id);
    const notify = vi.fn();

    const checkIn = await createVolunteerCheckIn(
      { volunteerId, incidentId: ids.incidentA, name: "Live Volunteer" },
      { db: pool, notify },
    );

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(EVENTS.CHECK_IN_UPDATED, {
      incidentId: ids.incidentA,
      checkInId: checkIn.id,
      volunteerId,
      teamId: null,
      action: "created",
    });
  });

  it("announces a team assignment so dashboards can move the volunteer", async () => {
    const notify = vi.fn();

    await assignVolunteerToTeam(ids.checkInA, ids.teamA, { db: pool, notify });

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      EVENTS.CHECK_IN_UPDATED,
      expect.objectContaining({
        incidentId: ids.incidentA,
        checkInId: ids.checkInA,
        volunteerId: ids.volunteerA,
        teamId: ids.teamA,
        action: "assigned",
      }),
    );
  });

  it("moves a checked-in volunteer to the new team when reassigned", async () => {
    await reassignVolunteerToTeam(ids.volunteerA, ids.teamA, {
      db: pool,
      notify: vi.fn(),
    });

    const groups = await getCheckedInVolunteersByTeam(ids.incidentA, {
      db: pool,
    });
    const teamGroup = groups.find((group) => group.teamId === ids.teamA);

    expect(teamGroup).toBeDefined();
    expect(teamGroup.volunteers.map((entry) => entry.volunteerId)).toContain(
      ids.volunteerA,
    );
  });

  it("announces a check-out so the volunteer leaves the list", async () => {
    const notify = vi.fn();

    await closeVolunteerCheckIn(ids.checkInA, { db: pool, notify });

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      EVENTS.CHECK_IN_UPDATED,
      expect.objectContaining({
        incidentId: ids.incidentA,
        checkInId: ids.checkInA,
        volunteerId: ids.volunteerA,
        action: "closed",
      }),
    );
  });

  it("does not announce anything when the check-in is rejected", async () => {
    const notify = vi.fn();

    await expect(
      createVolunteerCheckIn(
        { volunteerId: ids.volunteerA, incidentId: ids.incidentA },
        { db: pool, notify },
      ),
    ).rejects.toThrow();

    expect(notify).not.toHaveBeenCalled();
  });
});
