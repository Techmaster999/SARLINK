import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {
  lockSubmittedCheckIn,
  saveVolunteerResources,
  validateVolunteerCheckInSubmission,
  createVolunteerCheckIn,
} from "../services/checkInService.js";
import checkInRouter from "../routes/checkIn.routes.js";
import { errorHandler } from "../middleware/errorHandler.js";

const servers = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map(
    (server) => new Promise((resolve) => server.close(resolve)),
  ));
});

function inMemoryDb() {
  const rows = [];
  let nextId = 1;
  const db = {
    rows,
    query: async (sql, params = []) => {
      const normalized = sql.replace(/\s+/g, " ").trim().toUpperCase();
      if (normalized.startsWith("SELECT * FROM VOLUNTEER_CHECK_INS WHERE VOLUNTEER_ID = $1")) {
        const row = rows.find((r) => r.volunteer_id === Number(params[0]) && r.closed_at == null);
        return { rows: row ? [row] : [] };
      }
      if (normalized.startsWith("INSERT INTO VOLUNTEER_CHECK_INS")) {
        const [volunteerId, incidentId, teamId] = params;
        const row = {
          id: nextId++,
          volunteer_id: Number(volunteerId),
          incident_id: Number(incidentId),
          team_id: teamId ?? null,
          checked_in_at: new Date("2026-11-28T15:00:00.000Z"),
          team_assigned_at: null,
          submitted_at: null,
          closed_at: null,
        };
        rows.push(row);
        return { rows: [row] };
      }
      if (normalized.startsWith("UPDATE VOLUNTEER_CHECK_INS SET SUBMITTED_AT")) {
        const row = rows.find((r) => r.id === Number(params[0]));
        if (!row) return { rows: [] };
        row.submitted_at ??= new Date("2026-11-28T16:00:00.000Z");
        return { rows: [row] };
      }
      if (normalized.startsWith("SELECT * FROM VOLUNTEER_CHECK_INS WHERE ID = $1")) {
        const row = rows.find((r) => r.id === Number(params[0]));
        return { rows: row ? [row] : [] };
      }
      return { rows: [] };
    },
    connect: async () => ({
      query: async (sql, params = []) => {
        const normalized = sql.replace(/\s+/g, " ").trim().toUpperCase();
        if (normalized.startsWith("SELECT ID, VOLUNTEER_ID, INCIDENT_ID, SUBMITTED_AT")) {
          const row = rows.find((r) => r.id === Number(params[0]));
          return { rows: row ? [row] : [] };
        }
        if (normalized === "BEGIN" || normalized === "COMMIT" || normalized === "ROLLBACK") {
          return { rows: [] };
        }
        return { rows: [] };
      },
      release() {},
    }),
  };
  return db;
}

async function startCheckInServer(db, user = null) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = { user };
    next();
  });
  app.locals.db = db;
  app.use("/api/check-ins", checkInRouter);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, "127.0.0.1", () => resolve(listeningServer));
  });
  servers.push(server);
  const { port } = server.address();
  return `http://127.0.0.1:${port}`;
}

async function post(baseUrl, path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Volunteer check-in submission", () => {
  it("accepts a valid submission", async () => {
    const db = inMemoryDb();
    await createVolunteerCheckIn({ volunteerId: 7, incidentId: 101 }, { db });
    const baseUrl = await startCheckInServer(db, { id: 7 });

    const response = await post(baseUrl, "/api/check-ins/1/submit", {
      arrivalTime: "14:30",
      hasHardCheckoutTime: true,
      checkoutTime: "18:30",
    });

    assert.equal(response.status, 200);
  });

  it("accepts a blank optional checkout time", async () => {
    assert.equal(validateVolunteerCheckInSubmission({
      arrivalTime: "14:30",
      checkoutTime: "",
    }), true);
  });

  it("rejects a missing arrival time", async () => {
    const db = inMemoryDb();
    const baseUrl = await startCheckInServer(db, { id: 7 });
    const response = await post(baseUrl, "/api/check-ins/1/submit", {
      checkoutTime: "",
    });

    assert.equal(response.status, 400);
  });

  it("rejects an invalid checkout time", async () => {
    const db = inMemoryDb();
    const baseUrl = await startCheckInServer(db, { id: 7 });
    const response = await post(baseUrl, "/api/check-ins/1/submit", {
      arrivalTime: "14:30",
      checkoutTime: "25:99",
    });

    assert.equal(response.status, 400);
  });

  it("rejects a checkout earlier than arrival", async () => {
    const db = inMemoryDb();
    const baseUrl = await startCheckInServer(db, { id: 7 });
    const response = await post(baseUrl, "/api/check-ins/1/submit", {
      arrivalTime: "14:30",
      checkoutTime: "13:00",
    });

    assert.equal(response.status, 400);
  });

  it("accepts a submission with a blank optional checkout through the route", async () => {
    const db = inMemoryDb();
    await createVolunteerCheckIn({ volunteerId: 7, incidentId: 101 }, { db });
    const baseUrl = await startCheckInServer(db, { id: 7 });

    const response = await post(baseUrl, "/api/check-ins/1/submit", {
      arrivalTime: "14:30",
      checkoutTime: "",
    });

    assert.equal(response.status, 200);
  });

  it("prevents multiple active incidents", async () => {
    const db = inMemoryDb();
    await createVolunteerCheckIn({ volunteerId: 7, incidentId: 101 }, { db });
    await assert.rejects(
      createVolunteerCheckIn({ volunteerId: 7, incidentId: 202 }, { db }),
      /cannot check into more than one/i,
    );
  });

  it("locks a submitted check-in", async () => {
    const db = inMemoryDb();
    const checkIn = await createVolunteerCheckIn(
      { volunteerId: 7, incidentId: 101 },
      { db },
    );
    const locked = await lockSubmittedCheckIn(checkIn.id, { db });
    assert.equal(locked.isLocked, true);

    await assert.rejects(
      saveVolunteerResources(checkIn.id, ["radio"], { db }),
      /already submitted/i,
    );
  });

  it("rejects unauthenticated submission through the submit route", async () => {
    const db = inMemoryDb();
    const baseUrl = await startCheckInServer(db, null);

    const response = await post(baseUrl, "/api/check-ins/1/submit", {
      arrivalTime: "14:30",
      checkoutTime: "",
    });
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.match(body.message, /sign in/i);
  });

  it("returns a server error when submission database work fails", async () => {
    const db = {
      query: async () => {
        throw new Error("database unavailable");
      },
    };
    const baseUrl = await startCheckInServer(db, { id: 7 });

    const response = await post(baseUrl, "/api/check-ins/1/submit", {
      arrivalTime: "14:30",
      checkoutTime: "",
    });

    const body = await response.json();
    assert.equal(response.status, 500);
    assert.equal(body.message, "Something went wrong on the server.");
  });
});
