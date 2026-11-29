/* DT-182: Test valid, incomplete, and invalid check-in submissions */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createCheckIn,
  saveCheckInResources,
  submitCheckIn,
} from "../controllers/checkInController.js";
import { errorHandler } from "../middleware/errorHandler.js";

const authenticatedVolunteer = {
  id: 42,
  name: "SAR. Marcus Greene",
  badgeNumber: "SAR-204",
};

function createInMemoryCheckInDb({ failure } = {}) {
  const rows = [];
  const resourceRows = [];
  let nextId = 1;

  return {
    rows,
    async query(sql, params = []) {
      if (failure) throw failure;

      const normalized = sql.replace(/\s+/g, " ").trim().toUpperCase();
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(normalized)) {
        return { rows: [] };
      }

      if (
        normalized.startsWith(
          "SELECT * FROM VOLUNTEER_CHECK_INS WHERE VOLUNTEER_ID = $1",
        )
      ) {
        const row = rows.find(
          (checkIn) =>
            checkIn.volunteer_id === Number(params[0]) &&
            checkIn.closed_at == null,
        );
        return { rows: row ? [row] : [] };
      }

      if (normalized.startsWith("INSERT INTO VOLUNTEER_CHECK_INS")) {
        const [
          volunteerId,
          incidentId,
          teamId,
          name,
          badgeNumber,
          arrivalTime,
          checkoutTime,
        ] = params;
        const row = {
          id: nextId++,
          volunteer_id: volunteerId,
          incident_id: incidentId,
          team_id: teamId,
          volunteer_name: name,
          sar_badge_number: badgeNumber,
          arrival_time: arrivalTime,
          checkout_time: checkoutTime,
          checked_in_at: new Date("2026-11-29T14:00:00.000Z"),
          submitted_at: null,
          closed_at: null,
        };
        rows.push(row);
        return { rows: [row] };
      }

      if (normalized.startsWith("UPDATE VOLUNTEER_CHECK_INS SET SUBMITTED_AT")) {
        const row = rows.find((checkIn) => checkIn.id === Number(params[0]));
        if (!row || row.submitted_at != null) return { rows: [] };
        row.submitted_at = new Date("2026-11-29T14:30:00.000Z");
        return { rows: [row] };
      }

      if (normalized.startsWith("SELECT * FROM VOLUNTEER_CHECK_INS WHERE ID = $1")) {
        const row = rows.find((checkIn) => checkIn.id === Number(params[0]));
        return { rows: row ? [row] : [] };
      }

      if (
        normalized.startsWith(
          "SELECT ID, VOLUNTEER_ID, INCIDENT_ID, SUBMITTED_AT FROM VOLUNTEER_CHECK_INS",
        )
      ) {
        const row = rows.find((checkIn) => checkIn.id === Number(params[0]));
        return {
          rows: row
            ? [
                {
                  id: row.id,
                  volunteer_id: row.volunteer_id,
                  incident_id: row.incident_id,
                  submitted_at: row.submitted_at,
                },
              ]
            : [],
        };
      }

      if (normalized.startsWith("SELECT RESOURCE_TYPE FROM VOLUNTEER_CHECK_IN_RESOURCES")) {
        const checkInId = Number(params[0]);
        return {
          rows: resourceRows.filter((resource) => resource.check_in_id === checkInId),
        };
      }

      if (normalized.startsWith("DELETE FROM VOLUNTEER_CHECK_IN_RESOURCES")) {
        const checkInId = Number(params[0]);
        for (let index = resourceRows.length - 1; index >= 0; index -= 1) {
          if (resourceRows[index].check_in_id === checkInId) {
            resourceRows.splice(index, 1);
          }
        }
        return { rows: [] };
      }

      if (normalized.startsWith("INSERT INTO VOLUNTEER_CHECK_IN_RESOURCES")) {
        const [checkInId, volunteerId, incidentId, resourceTypes] = params;
        const inserted = (resourceTypes ?? []).map((resourceType) => {
          const row = {
            check_in_id: Number(checkInId),
            volunteer_id: Number(volunteerId),
            incident_id: Number(incidentId),
            resource_type: resourceType,
          };
          resourceRows.push(row);
          return { resource_type: resourceType };
        });
        return { rows: inserted };
      }

      throw new Error(`Unexpected SQL in check-in submission test: ${normalized}`);
    },
  };
}

async function callController(controller, { body = {}, params = {}, session, db }) {
  const response = {
    statusCode: 200,
    body: undefined,
    error: undefined,
  };
  const req = {
    body,
    params,
    session,
    app: { locals: { db } },
  };
  const res = {
    locals: {},
    status(code) {
      response.statusCode = code;
      return this;
    },
    location() {
      return this;
    },
    json(payload) {
      response.body = payload;
      return this;
    },
  };

  await controller(req, res, (error) => {
    response.error = error;
  });
  return response;
}

function renderServerError(error) {
  const response = {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  errorHandler(error, {}, response, (nextError) => {
    throw nextError;
  });
  return response;
}

describe("DT-182: Volunteer check-in submission", () => {
  it("saves a complete valid check-in successfully", async () => {
    const db = createInMemoryCheckInDb();
    const result = await callController(createCheckIn, {
      session: { user: authenticatedVolunteer },
      body: {
        incidentId: 101,
        arrivalTime: "2026-11-29T15:00:00.000Z",
        checkoutTime: "2026-11-29T18:00:00.000Z",
      },
      db,
    });

    assert.equal(result.error, undefined);
    assert.equal(result.statusCode, 201);
    assert.equal(result.body.volunteerId, authenticatedVolunteer.id);
    assert.equal(result.body.incidentId, 101);
    assert.equal(result.body.arrivalTime, "2026-11-29T15:00:00.000Z");
    assert.equal(result.body.checkoutTime, "2026-11-29T18:00:00.000Z");
    assert.equal(result.body.name, authenticatedVolunteer.name);
    assert.equal(result.body.badgeNumber, authenticatedVolunteer.badgeNumber);
    assert.equal(db.rows.length, 1);
  });

  it("rejects a check-in without an arrival time", async () => {
    const result = await callController(createCheckIn, {
      session: { user: authenticatedVolunteer },
      body: { incidentId: 101 },
      db: createInMemoryCheckInDb(),
    });

    assert.equal(result.error?.status, 400);
  });

  it("rejects an invalid checkout time", async () => {
    const result = await callController(createCheckIn, {
      session: { user: authenticatedVolunteer },
      body: {
        incidentId: 101,
        arrivalTime: "2026-11-29T15:00:00.000Z",
        checkoutTime: "not-a-time",
      },
      db: createInMemoryCheckInDb(),
    });

    assert.equal(result.error?.status, 400);
  });

  it("prevents editing a submitted check-in", async () => {
    const db = createInMemoryCheckInDb();
    const created = await callController(createCheckIn, {
      session: { user: authenticatedVolunteer },
      body: {
        incidentId: 101,
        arrivalTime: "2026-11-29T15:00:00.000Z",
      },
      db,
    });
    assert.equal(created.statusCode, 201);

    const submitted = await callController(submitCheckIn, {
      params: { checkInId: String(created.body.id) },
      db,
    });
    assert.equal(submitted.statusCode, 200);
    assert.equal(submitted.body.isLocked, true);

    const edited = await callController(saveCheckInResources, {
      session: { user: authenticatedVolunteer },
      params: { checkInId: String(created.body.id) },
      body: { resources: ["vehicle"] },
      db,
    });
    assert.equal(edited.error?.status, 409);
  });

  it("returns an appropriate server error when the database fails", async () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      const result = await callController(createCheckIn, {
        session: { user: authenticatedVolunteer },
        body: {
          incidentId: 101,
          arrivalTime: "2026-11-29T15:00:00.000Z",
        },
        db: createInMemoryCheckInDb({
          failure: new Error("database unavailable"),
        }),
      });
      const response = renderServerError(result.error);

      assert.equal(response.statusCode, 500);
      assert.deepEqual(response.body, {
        message: "Something went wrong on the server.",
      });
    } finally {
      console.error = originalConsoleError;
    }
  });
});
