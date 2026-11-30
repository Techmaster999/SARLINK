// @vitest-environment node
/* DT-189 & DT-196 — API tests for the check-in routes.

DT-189 (testTeamAssignmentSelection) covers the team-assignment criteria and
DT-196 (testAvailableResourceSelection) covers the resource criteria. The
tickets were templated for MongoDB Memory Server; this codebase is Postgres,
so the scenarios run against a disposable `sarlink_test` database instead
(see tests/helpers/testDb.js — the dev database perndb is never touched).

The check-in router is mounted in a test harness here on purpose: mounting it
in src/index.js is DT-187's scope. The harness injects the IST session that
requireIst expects, because the API server doesn't mount express-session yet.

Not covered here: DT-189's "The assigned team appears correctly to Incident
Commanders" — that display feature is DT-188 and doesn't exist yet. */

import request from "supertest";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import checkInRouter from "../../src/routes/checkIn.routes.js";
import { errorHandler } from "../../src/middleware/errorHandler.js";
import { pool } from "../../src/config/db.js";
import {
  applyMigrations,
  ensureTestDatabase,
  resetTestSchema,
  seedCheckInFixtures,
  truncateCheckInTables,
} from "../helpers/testDb.js";

const istSession = (req, res, next) => {
  req.session = { user: { role: "IST", email: "ist@test.example" } };
  next();
};

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(istSession);
  app.locals.db = pool;
  app.use("/api/check-ins", checkInRouter);
  app.use(errorHandler);
  return app;
}

const app = buildApp();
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

const asResult = (ac, response, expected, extraCheck = () => true) => ({
  ac,
  status: response.status,
  ok: response.status === expected.status && extraCheck(response),
});

/** DT-189 — every team-assignment acceptance criterion, against the real API. */
export async function testTeamAssignmentSelection() {
  const results = [];

  // A check-in without a team assignment is rejected.
  const missing = await request(app)
    .put(`/api/check-ins/${ids.checkInA}/team`)
    .send({});
  results.push(
    asResult("A check-in without a team assignment is rejected", missing, { status: 400 },
      (res) => Boolean(res.body.errors?.teamId)),
  );

  // A volunteer cannot select multiple teams (an array of team IDs is rejected
  // before it can ever reach the database — the DT-186 server criterion).
  const multiple = await request(app)
    .put(`/api/check-ins/${ids.checkInA}/team`)
    .send({ teamId: [ids.teamA, ids.teamB] });
  results.push(
    asResult("A volunteer cannot select multiple teams", multiple, { status: 400 }),
  );

  // A nonexistent team cannot be assigned.
  const nonexistent = await request(app)
    .put(`/api/check-ins/${ids.checkInA}/team`)
    .send({ teamId: 999999 });
  results.push(
    asResult("A nonexistent team cannot be assigned", nonexistent, { status: 404 }),
  );

  // A team from another incident cannot be selected.
  const otherIncident = await request(app)
    .put(`/api/check-ins/${ids.checkInA}/team`)
    .send({ teamId: ids.teamB });
  results.push(
    asResult("A team from another incident cannot be selected", otherIncident, { status: 409 },
      (res) => res.body.message === "That team belongs to a different incident."),
  );

  // A check-in with a valid team assignment succeeds.
  const valid = await request(app)
    .put(`/api/check-ins/${ids.checkInA}/team`)
    .send({ teamId: ids.teamA });
  results.push(
    asResult("A check-in with a valid team assignment succeeds", valid, { status: 200 },
      (res) => res.body.teamId === ids.teamA && Boolean(res.body.teamAssignedAt)),
  );

  return results;
}


/** DT-196 — every resource acceptance criterion, against the real API. */
export async function testAvailableResourceSelection() {
  const results = [];
  const putResources = (checkInId, resources) =>
    request(app).put(`/api/check-ins/${checkInId}/resources`).send({ resources });
  const sameMembers = (response, expected) =>
    JSON.stringify([...response.body.resources].sort()) === JSON.stringify([...expected].sort());

  // A check-in with equipment selected saves successfully.
  const equipment = await putResources(ids.checkInA, ["radio"]);
  results.push(
    asResult("A check-in with equipment selected saves successfully", equipment, { status: 200 },
      (res) => sameMembers(res, ["radio"])),
  );

  // A check-in with a vehicle selected saves successfully.
  const vehicle = await putResources(ids.checkInA, ["vehicle"]);
  results.push(
    asResult("A check-in with a vehicle selected saves successfully", vehicle, { status: 200 },
      (res) => sameMembers(res, ["vehicle"])),
  );

  // A check-in with a dog selected saves successfully.
  const dog = await putResources(ids.checkInA, ["k9"]);
  results.push(
    asResult("A check-in with a dog selected saves successfully", dog, { status: 200 },
      (res) => sameMembers(res, ["k9"])),
  );

  // A check-in with multiple resources saves successfully.
  const multiple = await putResources(ids.checkInA, ["vehicle", "radio", "k9"]);
  results.push(
    asResult("A check-in with multiple resources saves successfully", multiple, { status: 200 },
      (res) => sameMembers(res, ["vehicle", "radio", "k9"])),
  );

  // A check-in with no resources behaves correctly (an empty list clears them).
  const none = await putResources(ids.checkInA, []);
  results.push(
    asResult("A check-in with no resources behaves correctly", none, { status: 200 },
      (res) => res.body.resources.length === 0),
  );

  // Duplicate resource values are rejected (also enforced by the primary key).
  const duplicates = await putResources(ids.checkInA, ["radio", "radio"]);
  results.push(
    asResult("Duplicate resource values are rejected", duplicates, { status: 400 }),
  );

  // Invalid resource values are rejected.
  const invalid = await putResources(ids.checkInA, ["spacesuit"]);
  results.push(
    asResult("Invalid resource values are rejected", invalid, { status: 400 }),
  );

  // A check-in that does not exist cannot be updated.
  const missingCheckIn = await putResources(999999, ["radio"]);
  results.push(
    asResult("A check-in that does not exist cannot be updated", missingCheckIn, { status: 404 }),
  );

  // Submitted resource information cannot be edited.
  const submit = await request(app).post(`/api/check-ins/${ids.checkInB}/submit`);
  const locked = submit.status === 200 && submit.body.isLocked === true;
  const editLocked = await putResources(ids.checkInB, ["radio"]);
  results.push({
    ac: "Submitted resource information cannot be edited",
    status: editLocked.status,
    ok: locked && editLocked.status === 409,
  });

  return results;
}

describe("DT-189 testTeamAssignmentSelection — team assignment API", () => {
  it("satisfies every team-assignment acceptance criterion", async () => {
    const results = await testTeamAssignmentSelection();
    for (const result of results) {
      expect(result.ok, `${result.ac} (got ${result.status})`).toBe(true);
    }
    expect(results).toHaveLength(5);
  });
});

describe("DT-196 testAvailableResourceSelection — resource API", () => {
  it("satisfies every resource acceptance criterion", async () => {
    const results = await testAvailableResourceSelection();
    for (const result of results) {
      expect(result.ok, `${result.ac} (got ${result.status})`).toBe(true);
    }
    expect(results).toHaveLength(9);
  });
});
