/* DT-175: Server-side volunteer identity attachment and verification tests */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCheckIn } from "../controllers/checkInController.js";
import {
  attachVolunteerIdentityToCheckIn,
  getCurrentVolunteerIdentity,
} from "../services/authService.js";

describe("DT-175: Server Volunteer Identity Attachment", () => {
  const authenticatedVolunteer = {
    volunteerId: 42,
    name: "SAR. Marcus Greene",
    badgeNumber: "SAR-204",
  };

  it("extracts the current volunteer's name and SAR badge number via getCurrentVolunteerIdentity()", () => {
    const identity = getCurrentVolunteerIdentity({
      session: { user: authenticatedVolunteer },
    });

    assert.deepEqual(identity, {
      volunteerId: 42,
      name: "SAR. Marcus Greene",
      volunteerName: "SAR. Marcus Greene",
      badgeNumber: "SAR-204",
      sarBadgeNumber: "SAR-204",
    });
  });

  it("prevents a volunteer from submitting a check-in for another volunteer (403 Forbidden)", async () => {
    assert.throws(
      () =>
        attachVolunteerIdentityToCheckIn(
          { name: "Another Volunteer", badgeNumber: "SAR-999" },
          { session: { user: authenticatedVolunteer } }
        ),
      /Volunteers cannot submit a check-in for another volunteer/i
    );

    let capturedErr = null;
    const req = {
      session: { user: authenticatedVolunteer },
      body: {
        incidentId: 1,
        name: "Another Volunteer",
        badgeNumber: "SAR-999",
      },
    };
    const res = {
      status() {
        return this;
      },
      location() {
        return this;
      },
      json() {},
    };

    await createCheckIn(req, res, (err) => {
      capturedErr = err;
    });
    assert.ok(capturedErr);
    assert.equal(capturedErr.status, 403);
  });

  it("prevents an unauthenticated user from submitting a check-in (401 Unauthorized)", async () => {
    let capturedErr = null;
    const req = { session: {}, body: { incidentId: 1 } };
    const res = {
      status() {
        return this;
      },
      location() {
        return this;
      },
      json() {},
    };

    await createCheckIn(req, res, (err) => {
      capturedErr = err;
    });
    assert.ok(capturedErr);
    assert.equal(capturedErr.status, 401);
  });

  it("saves the volunteer identity information with the check-in record on the server", async () => {
    const mockDb = {
      query: async (sql) => {
        const normalized = sql.replace(/\s+/g, " ").trim().toUpperCase();
        if (normalized.startsWith("SELECT * FROM VOLUNTEER_CHECK_INS WHERE VOLUNTEER_ID = $1")) {
          return { rows: [] };
        }
        return {
          rows: [
            {
              id: 10,
              volunteer_id: 42,
              incident_id: 1,
              volunteer_name: "SAR. Marcus Greene",
              sar_badge_number: "SAR-204",
              arrival_time: "2026-11-27T14:30:00.000Z",
              checkout_time: null,
              team_id: null,
              checked_in_at: new Date("2026-11-27T14:00:00.000Z"),
              team_assigned_at: null,
              submitted_at: null,
              closed_at: null,
            },
          ],
        };
      },
    };

    let statusCode = null;
    let bodyPayload = null;
    let nextErr = null;

    const req = {
      session: { user: authenticatedVolunteer },
      body: { incidentId: 1, arrivalTime: "2026-11-27T14:30:00.000Z" },
      app: { locals: { db: mockDb } },
    };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      location() {
        return this;
      },
      json(data) {
        bodyPayload = data;
      },
    };

    await createCheckIn(req, res, (err) => {
      nextErr = err;
    });

    assert.equal(nextErr, null);
    assert.equal(statusCode, 201);
    assert.equal(bodyPayload.id, 10);
    assert.equal(bodyPayload.volunteerId, 42);
    assert.equal(bodyPayload.name, "SAR. Marcus Greene");
    assert.equal(bodyPayload.volunteerName, "SAR. Marcus Greene");
    assert.equal(bodyPayload.badgeNumber, "SAR-204");
    assert.equal(bodyPayload.sarBadgeNumber, "SAR-204");
  });
});
