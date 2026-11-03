# Testing

Run commands from the repository root after `npm ci`.

## Main checks

```bash
npm run format:check
npm run check
npm test
npm run build
```

GitHub Actions runs these checks on pushes and pull requests using Node.js 22. `format:check` checks TypeScript, JavaScript, and JSON. To check documentation formatting separately:

```bash
npx prettier --check README.md CONTRIBUTING.md "docs/*.md"
```

## Backend tests

Vitest and Supertest exercise the REST API against an isolated MongoDB 7 replica set created by `mongodb-memory-server`. They use a disposable database and do not connect to the business database configured in `.env`.

Coverage includes authentication, origin and cookie policy, owner isolation, validation, attendance, subscription credits, makeups, invoices, payment allocation and reversal, reports, backup restoration, schedule conflicts, concurrent writes, and retry safety. Tests also cover local-time recurrences across daylight-saving transitions.

The first run may download a MongoDB binary into `.cache/mongodb`. Allow the download to finish; later runs reuse the cached binary.

## Browser tests

Install Google Chrome, then run:

```bash
npm run test:e2e
```

Playwright uses the `chrome` channel in headless mode. The test server starts a disposable MongoDB replica set, the API on port **4017**, and the frontend on port **5187**. Keep these ports free. The backend is built automatically before the suite starts.

To run a focused scenario:

```bash
npm run test:e2e -- student-booking.spec.ts
```

The workflows cover registration and login, student/group booking, recurring timetables, attendance and cycle completion, collection, reports, parent summaries, backup flows, Arabic/English layouts, and mobile usability. They create synthetic records in their own database.

Screenshots, failed-test traces, and downloaded exports are written under ignored `test-results/`. The README's teacher-home screenshot comes from an isolated browser test and contains no real student data.

## Local database persistence check

```bash
node scripts/verify-local-mongo.mjs
```

This checks real transactions, occupied-port handling, and data persistence after a restart using a temporary database under `.cache/`. It does not use `.data/mongodb`.

## Troubleshooting

| Symptom                                    | Action                                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| First test startup takes longer            | Allow the MongoDB binary download; check network access if it fails.                                  |
| Browser executable is missing              | Install Google Chrome, which is the channel selected in `playwright.config.ts`.                       |
| Browser server cannot start                | Free ports 4017 and 5187, then rerun the suite.                                                       |
| Transactions fail during local development | Use a replica set and the matching URI from the README. A standalone MongoDB service is insufficient. |

Docker image builds and production infrastructure require separate validation in the target environment. A passing local build does not verify deployment credentials, TLS, database network rules, or off-host backup recovery.
