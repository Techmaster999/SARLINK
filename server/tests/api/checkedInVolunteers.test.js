// @vitest-environment node
/* DT-188 — GET /api/incidents/:incidentId/checked-in-volunteers.
Runs the real incident router against the disposable sarlink_test database
(see tests/helpers/testDb.js; the dev database perndb is never touched).
The router is mounted here with an injected IST session because the API server
doesn't mount express-session yet (requireRole TODO). */

import request from "supertest";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import incidentRouter from "../../src/routes/incident.routes.js";
import { errorHandler } from "../../src/middleware/errorHandler.js";
import { pool } from "../../src/config/db.js";
import {
  applyMigrations,
  ensureTestDatabase,
  resetTestSchema,
  seedCheckInFixtures,
  truncateCheckInTables,
} from "../helpers/testDb.js";

const sessionAs = (role) => (req, res, next) => {
  req.session = { user: role ? { role, email: "test@test.example" } : undefined };
  next();
};

function buildApp(role = "IST") {
  const app = express();
  app.use(express.json());
  app.use(sessionAs(role));
  app.locals.db = pool;
  app.use("/api/incidents", incidentRouter);
  app.use(errorHandler);
  return app;
}

const istApp = buildApp("IST");
let ids;
let emptyIncidentId;
let otherIncidentVolunteerName = "Volunteer From Incident B";

beforeAll(async () => {
  await ensureTestDatabase();
  await resetTestSchema(pool);
  await applyMigrations(pool);
});

beforeEach(async () => {
  await truncateCheckInTables(pool);
  ids = await seedCheckInFixtures(pool);

  // Volunteer A's check-in is assigned to Team A1; volunteer B's stays unassigned.
  await pool.query(`UPDATE volunteer_check_ins SET team_id = $1 WHERE id = $2`, [
    ids.teamA,
    ids.checkInA,
  ]);

  // A volunteer checked in to incident B must never show up for incident A.
  const { rows: volBRows } = await pool.query(
    `INSERT INTO volunteers (incident_id, name) VALUES ($1, $2) RETURNING id`,
    [ids.incidentB, otherIncidentVolunteerName],
  );
  await pool.query(
    `INSERT INTO volunteer_check_ins (volunteer_id, incident_id) VALUES ($1, $2)`,
    [Number(volBRows[0].id), ids.incidentB],
  );

  // An incident with no check-ins at all.
  const { rows: emptyRows } = await pool.query(
    `INSERT INTO incidents (incident_name, case_id, occurred_at, location, coordinator, mutual_aid)
     VALUES ('Quiet incident', 'TEST-188-C', now(), 'Test location', 'Tester', FALSE)
     RETURNING id`,
  );
  emptyIncidentId = Number(emptyRows[0].id);
});

afterAll(async () => {
  await pool.end();
});

const getCheckedIn = (incidentId, app = istApp) =>
  request(app).get(`/api/incidents/${incidentId}/checked-in-volunteers`);

const flatten = (groups) => groups.flatMap((group) => group.volunteers);

describe("DT-188 checked-in volunteers by team API", () => {
  it("shows each checked-in volunteer under their assigned team", async () => {
    const response = await getCheckedIn(ids.incidentA);
    expect(response.status).toBe(200);

    const teamGroup = response.body.find((group) => group.teamId === ids.teamA);
    expect(teamGroup).toBeDefined();
    expect(teamGroup.teamName).toBe("Team A1");
    const volunteer = teamGroup.volunteers.find((entry) => entry.volunteerId === ids.volunteerA);
    expect(volunteer.name).toBe("Volunteer A");
    expect(volunteer.checkInId).toBe(ids.checkInA);
  });

  it("shows volunteers without a team under 'Awaiting team assignment'", async () => {
    const response = await getCheckedIn(ids.incidentA);
    const unassigned = response.body.find((group) => group.teamId === null);
    expect(unassigned).toBeDefined();
    expect(unassigned.teamName).toBe("Awaiting team assignment");
    expect(unassigned.volunteers.some((entry) => entry.volunteerId === ids.volunteerB)).toBe(true);
  });

  it("never lists a volunteer under more than one team", async () => {
    const response = await getCheckedIn(ids.incidentA);
    const volunteerIds = flatten(response.body).map((entry) => entry.volunteerId);
    expect(new Set(volunteerIds).size).toBe(volunteerIds.length);
  });

  it("only shows information belonging to the selected incident", async () => {
    const incidentA = await getCheckedIn(ids.incidentA);
    const namesA = flatten(incidentA.body).map((entry) => entry.name);
    expect(namesA).not.toContain(otherIncidentVolunteerName);

    const incidentB = await getCheckedIn(ids.incidentB);
    const namesB = flatten(incidentB.body).map((entry) => entry.name);
    expect(namesB).toEqual([otherIncidentVolunteerName]);
  });

  it("returns an empty list for an incident with no check-ins", async () => {
    const response = await getCheckedIn(emptyIncidentId);
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("answers 404 for a nonexistent incident", async () => {
    const response = await getCheckedIn(999999);
    expect(response.status).toBe(404);
  });

  it("answers 400 for an invalid incident id", async () => {
    const response = await request(istApp).get("/api/incidents/not-a-number/checked-in-volunteers");
    expect(response.status).toBe(400);
  });

  it("only lets IST and Sheriff accounts through", async () => {
    const unauthenticated = await getCheckedIn(ids.incidentA, buildApp(null));
    expect(unauthenticated.status).toBe(401);

    const wrongRole = await getCheckedIn(ids.incidentA, buildApp("Volunteer"));
    expect(wrongRole.status).toBe(403);

    const sheriff = await getCheckedIn(ids.incidentA, buildApp("Sheriff"));
    expect(sheriff.status).toBe(200);
  });
});
