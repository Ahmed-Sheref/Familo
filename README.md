<div align="center">
  <img src="frontend/public/familo-logo.png" alt="FAMILO" width="280" />
  <h1>FAMILO</h1>
  <p>A workspace for private tutors to manage students, lessons, attendance, and payments.</p>
  <p>Arabic &amp; English · RTL &amp; LTR · Desktop &amp; mobile</p>
  <p>
    <a href="https://github.com/Ahmed-Sheref/Familo/actions/workflows/ci.yml"><img src="https://github.com/Ahmed-Sheref/Familo/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  </p>
</div>

FAMILO brings a tutor's daily work into one place: plan individual and group lessons, record each student's progress, track what is due, and prepare parent follow-ups. Each teacher has an independent workspace backed by MongoDB.

The home page suggests one next step based on the teacher's records: add students, book a lesson, confirm today's attendance, or collect a due payment. Detailed tools are available from the account menu when needed.

![FAMILO teacher home in Arabic](docs/images/teacher-home.png)

[Getting started](#getting-started) · [Demo](#try-a-demo-workspace) · [Documentation](#documentation) · [Contributing](CONTRIBUTING.md)

## Features

- **Students and groups** — student profiles, optional guardian details, group memberships, and individual enrollments.
- **Lesson scheduling** — daily, weekly, and monthly views; recurring appointments; weekly booking with one confirmation, shared or per-day times, a recurrence summary, and conflict detection across repeat weeks.
- **Lesson register** — individual and group notebooks with attendance, lesson-cycle progress, term billing, postponements, and linked makeup lessons.
- **Billing and collection** — per-student dues, invoices, partial payments, allocation history, and auditable receipt reversals.
- **Reports** — revenue and attendance charts, date/student/group filters, and Arabic/English CSV exports.
- **Parent follow-up** — dated attendance summaries that teachers preview and copy to share themselves.
- **Backups** — teacher-scoped exports, restore previews, and confirmed restoration with a recovery copy.
- **Bilingual experience** — Arabic RTL and English LTR layouts, localized dates and numbers, and responsive mobile views.
- **Interactive tutorial** — a replayable spotlight tour through students, groups, scheduling, postponements, makeups, attendance, and collection, with examples that leave workspace records untouched. Start it from the help button in the top bar.
- **Account security** — teacher registration, bcrypt password hashing, HTTP-only cookie sessions, origin checks, rate limiting, and owner-scoped records.

Scheduling a lesson does not charge it. Attendance confirmation updates lesson counters and billing through database transactions. See [business rules](docs/BUSINESS-RULES.md) for the accounting and attendance conventions.

## Technology

| Layer          | Stack                                                            |
| -------------- | ---------------------------------------------------------------- |
| Frontend       | React 19, TypeScript, Vite, Tailwind CSS                         |
| Forms and data | React Hook Form, Zod, TanStack Query                             |
| API            | Node.js, Express 5, TypeScript                                   |
| Database       | MongoDB, Mongoose, multi-document transactions                   |
| Testing        | Vitest, Supertest, Playwright                                    |
| Tooling        | npm workspaces, dprint, Prettier, GitHub Actions, Docker Compose |

## Getting started

### Requirements

- Node.js **22.16+ within Node 22**, with npm 10+.
- A MongoDB **7+ replica set**. Use the local helper below, Docker Compose, or your own replica set/Atlas connection. A standalone MongoDB server cannot run the required transactions.

Run all commands from the repository root unless specified otherwise.

### 1. Install and configure

```bash
git clone https://github.com/Ahmed-Sheref/Familo.git
cd Familo
npm ci
```

Copy `.env.example` to `.env`:

```bash
# macOS / Linux
cp .env.example .env
```

```powershell
# PowerShell
Copy-Item .env.example .env
```

Generate a secret and paste the result into `JWT_SECRET` in `.env`:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

### 2. Start MongoDB

For local development without Docker, set this connection in `.env`:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27018/tutor?replicaSet=rs0&directConnection=true
```

Then start the persistent local replica set:

```bash
npm run db:local
```

Wait for `MongoDB is ready` and keep the terminal open. The helper downloads MongoDB on first use and retains records in the ignored `.data/mongodb` directory between restarts.

**Docker alternative:** keep the port **27017** URI from `.env.example`, run `docker compose up -d mongo`, and wait until `docker compose ps` reports the database healthy. For an existing replica set, configure its URI instead.

### 3. Start the application

In another terminal:

```bash
npm run dev
```

Open [localhost:5173](http://localhost:5173) and select **Create an account / إنشاء حساب**. The API runs on port 4000; Vite proxies `/api` so browser requests and sessions use the same origin.

New accounts start with an empty workspace. The default currency is **SAR** and timezone is **Asia/Riyadh**; both can be changed in Settings. Currency changes affect display and do not convert existing amounts.

## Try a demo workspace

With your development database running:

```bash
npm run seed:simple
```

This creates a separate teacher with three sample students, a mathematics group, individual English lessons, and partially completed lesson cycles. The command prints generated login credentials and saves them in the ignored `.env.simple-demo` file. Rerunning preserves changes to the demo account.

For a larger dataset with subscriptions, renewals, makeup lessons, and payments, use `npm run seed:demo`. These commands write to your configured database; use a development database for demos.

Follow [the Arabic walkthrough](docs/TRY-FAMILO.md) to complete a cycle and record a payment. For an optional initial administrator, configure `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME`, then run `npm run seed`.

## Development commands

| Command                | Purpose                                                    |
| ---------------------- | ---------------------------------------------------------- |
| `npm run dev`          | Start the API and frontend together                        |
| `npm run db:local`     | Start a persistent local MongoDB replica set on port 27018 |
| `npm run check`        | Check TypeScript in both workspaces                        |
| `npm test`             | Run backend unit and database integration tests            |
| `npm run test:e2e`     | Run browser tests using installed Google Chrome            |
| `npm run build`        | Build both workspaces for production                       |
| `npm run format`       | Format source code, styles, and documentation              |
| `npm run format:check` | Check code and JSON formatting                             |

Tests use disposable databases. MongoDB binaries may be downloaded on the first run. See [testing](docs/TESTING.md) for prerequisites, coverage, and browser artifacts.

## Project structure

```text
backend/         Express API, domain services, Mongoose models, and backend tests
frontend/        React application, bilingual UI, and responsive styles
tests/browser/   Playwright browser workflows
scripts/         Development database, formatting, and deployment helpers
deploy/azure/    PM2 and Nginx configuration for VM deployments
docs/            API, architecture, business rules, and operating guides
.github/         Continuous integration workflow
```

The repository uses one root lockfile and npm workspaces. The [code map](docs/CODE-STRUCTURE.md) explains the domain modules and shared UI.

## Deployment

For a complete local container setup, configure `.env` as above and run:

```bash
docker compose up -d --build
```

Open [localhost:8080](http://localhost:8080). The included MongoDB container is a local, unauthenticated replica set with loopback-only published ports.

Production requires HTTPS, a secured MongoDB replica set, persistent backup storage, and a same-origin `/api` reverse proxy. See [deployment](docs/DEPLOYMENT.md) for Docker, VM, and frontend hosting configuration.

## Documentation

| Guide                                            | Contents                                                  |
| ------------------------------------------------ | --------------------------------------------------------- |
| [API reference](docs/API.md)                     | Routes, request examples, authentication, and exports     |
| [Code map](docs/CODE-STRUCTURE.md)               | Backend domains and frontend feature organization         |
| [Business rules](docs/BUSINESS-RULES.md)         | Money, attendance, subscriptions, makeups, and reporting  |
| [Demo walkthrough — العربية](docs/TRY-FAMILO.md) | A guided sample lesson and payment workflow               |
| [Testing](docs/TESTING.md)                       | Automated checks, isolated databases, and troubleshooting |
| [Deployment](docs/DEPLOYMENT.md)                 | Environment configuration, hosting, and backups           |
| [Contributing](CONTRIBUTING.md)                  | Local workflow, conventions, and pull request checks      |
| [Brand assets](docs/BRAND.md)                    | Logo asset and provenance                                 |
