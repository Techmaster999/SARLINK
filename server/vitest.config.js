import { defineConfig } from "vitest/config";

// Check-in tests run against a disposable Postgres database (sarlink_test) so
// the dev database from docker-compose (perndb) is never touched. The tickets
// were templated for MongoDB Memory Server; this codebase is Postgres, so the
// disposable database plays that role. It requires the docker Postgres to be
// running: docker compose up -d postgres-db
export default defineConfig({
  test: {
    // Only the check-in API tests; src/tests/*.test.js belongs to the
    // node --test runner (other tickets' suites).
    include: ["tests/**/*.test.js"],
    // The files share one Postgres test database (schema reset + migrations in
    // beforeAll), so they must run one file at a time.
    fileParallelism: false,
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgres://myuser:mypassword@127.0.0.1:5432/sarlink_test",
    },
    hookTimeout: 30000,
    testTimeout: 20000,
  },
});
