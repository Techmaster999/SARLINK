import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

// Disposable test database for the check-in API tests. Never touches the dev
// database (perndb) that docker-compose runs. Override TEST_DATABASE_URL in CI
// or when Postgres is reachable through a container hostname (e.g. in Docker).
const DEFAULT_TEST_DB_URL =
  "postgres://myuser:mypassword@127.0.0.1:5432/sarlink_test";

export const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DB_URL;

function databaseUrlFor(connectionString, databaseName) {
  const url = new URL(connectionString);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

function databaseNameOf(connectionString) {
  const name = decodeURIComponent(
    new URL(connectionString).pathname.replace(/^\/+/, ""),
  );
  return name || "sarlink_test";
}

const ADMIN_URL =
  process.env.TEST_ADMIN_DATABASE_URL ??
  databaseUrlFor(TEST_DB_URL, "postgres");

export async function ensureTestDatabase() {
  const admin = new pg.Pool({ connectionString: ADMIN_URL });
  const databaseName = databaseNameOf(TEST_DB_URL);
  try {
    await admin.query(`CREATE DATABASE "${databaseName.replace(/"/g, '""')}"`);
  } catch (err) {
    if (err.code !== "42P04") throw err; // 42P04: database already exists
  } finally {
    await admin.end();
  }
}

export async function resetTestSchema(db) {
  await db.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
}

export async function applyMigrations(db) {
  const migrationsDir = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "db",
    "migrations",
  );
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.query(readFileSync(path.join(migrationsDir, file), "utf8"));
  }
  return files;
}

// Two incidents (so a team from "another incident" can be rejected) with one
// team each, two volunteers on incident A, and one unclosed check-in per
// volunteer (migration 009 allows many check-ins per volunteer but only one
// unclosed, and volunteer_check_in_resources needs the check-in's incident).
export async function seedCheckInFixtures(db) {
  const { rows: incidentRows } = await db.query(
    `INSERT INTO incidents (incident_name, case_id, occurred_at, location, coordinator, mutual_aid)
     VALUES
       ('Team assignment test incident', 'TEST-189-A', now(), 'Test location', 'Tester', FALSE),
       ('Team assignment test incident B', 'TEST-189-B', now(), 'Test location', 'Tester', FALSE)
     RETURNING id`,
  );
  const [incidentA, incidentB] = incidentRows.map((row) => Number(row.id));

  const { rows: teamRows } = await db.query(
    `INSERT INTO teams (incident_id, name, leader_id, color)
     VALUES ($1, 'Team A1', 'leader-a', '#0b2a5b'), ($2, 'Team B1', 'leader-b', '#0b2a5b')
     RETURNING id`,
    [incidentA, incidentB],
  );
  const [teamA, teamB] = teamRows.map((row) => Number(row.id));

  const { rows: volunteerRows } = await db.query(
    `INSERT INTO volunteers (incident_id, name)
     VALUES ($1, 'Volunteer A'), ($1, 'Volunteer B')
     RETURNING id`,
    [incidentA],
  );
  const [volunteerA, volunteerB] = volunteerRows.map((row) => Number(row.id));

  const { rows: checkInRows } = await db.query(
    `INSERT INTO volunteer_check_ins (volunteer_id, incident_id)
     VALUES ($1, $2), ($3, $2)
     RETURNING id`,
    [volunteerA, incidentA, volunteerB],
  );
  const [checkInA, checkInB] = checkInRows.map((row) => Number(row.id));

  return { incidentA, incidentB, teamA, teamB, volunteerA, volunteerB, checkInA, checkInB };
}

export async function truncateCheckInTables(db) {
  await db.query(
    `TRUNCATE volunteer_check_in_resources, volunteer_check_ins, volunteers, teams, incidents
     RESTART IDENTITY CASCADE`,
  );
}
