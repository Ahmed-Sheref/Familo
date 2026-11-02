# FAMILO — Private Tutor Management System

Arabic/English tutor management application with a separate React/Vite frontend and Express/Mongoose REST API. Arabic uses RTL and English uses LTR. Business data is persisted in MongoDB; an empty account shows empty states, never fabricated statistics. Teachers can create their own isolated accounts from the login page. No external messaging integration is included.

## Included

- Teacher self-registration and login, bcrypt passwords, HTTP-only JWT cookies, logout, password changes and session invalidation. Existing administrator accounts continue to work.
- A notebook home for teachers: open a group or individual notebook, mark attendance, and see each student's progress. Main destinations: My notebooks, Lesson schedule and Collect payments. The schedule has daily, weekly and monthly views, supports weekly recurring appointments, and confirms either everyone present or selected absences. Edit a scheduled lesson's notebook, time, duration and notes, for that occurrence or that and following occurrences. Recorded attendance and finances stay unchanged. Confirming updates the existing lesson and notebook counters together; merely scheduling never charges a lesson.
- Saudi riyal (SAR) is the default currency. Custom date/time pickers provide a month grid, today shortcut, and hour/minute choices across forms and filters, in Arabic and English.
- A new teacher home is the sign-in and root landing page, with six clear cards for schedule, students, groups, notebooks, subscriptions and collection. The schedule remains available at `/schedule` and notebooks at `/notebooks`. All time pickers use 12-hour hours and AM/PM. The separate weekly timetable editor has clickable day/time slots, multi-day selection for one group or student, proposed appointments and a single batch save for 1–26 repeating weeks. Batch saves reject overlaps atomically, remain safe to retry after attendance, preserve local time across DST, and never create attendance, credits or invoices until the teacher confirms attendance.
- Collection uses a searchable student directory with a group filter and a selected account panel. Each student appears once, with current dues, upcoming amounts, a chronological charge/payment history, and expandable cycle attendance. Payments are entered inline with receipt date, method, optional notes and a balance preview, allocated to the oldest outstanding invoices first through the existing transactional payment API. Mobile opens one student account at a time; the selected account survives reloads through its URL.
- Postpaid lesson cycles: choose a lesson count and a price. Only attended lessons count; each student becomes due independently when their count is complete. Postponed lessons do not count. Linked makeup chains prevent a lesson being counted twice. New cycles start with the next attended lesson, even if an earlier cycle still has unpaid money.
- Term notebooks: unlimited lessons with one invoice due on the last day of term. Open cycles retain their original price/count when rules change. Full or partial payments use the existing invoice/payment ledger and reports. The latest notebook lesson can be undone before its cycle receives a payment; reversals and voided invoices remain auditable.
- A generated transparent PNG FAMILO logo, integrated as an image in the navigation and login page. See `docs/BRAND.md` for the source prompt and asset path.
- A visible Arabic/English switch saved in the browser, including translated forms, statuses, dates, numbers and RTL/LTR layout. Student names and teacher-entered notes stay as entered.
- Forms retain their values across browser tab changes. General record forms recover non-password drafts from session storage, scoped to the account and record. Saving or cancelling clears the draft.
- Student CRUD/search/status/archive, guardian details and profile tabs for enrollments, subscriptions, attendance, payments and notes.
- Groups with capacity limits, independent student enrollments and balances, membership changes and historical attendance.
- Reusable monthly/term plans, per-student pricing/quotas, unlimited terms, expiration alerts, manual renewal and optional credit carryover.
- Individual/group scheduling, local-time recurring weekly lessons, day/week calendars, completion and cancellation.
- Per-student attendance decisions, explicit absence deductions, free/chargeable trials, insufficient-credit confirmation, corrections with immutable reversals.
- Makeup scheduling/rescheduling/cancellation, original-absence links, prevention of duplicate active appointments and default protection against double charging. Changes to the original deduction reconcile a completed makeup that still uses its default policy.
- Append-only credit ledger, reasons for manual adjustments, idempotency keys, optimistic attendance versions and transactional writes.
- Automatically generated invoices with discounts, partial payments/installments, payment allocation across multiple invoices, five payment methods and separate money/lesson balances.
- Real dashboard charts, date/student/group reports, CSV exports, teaching hours, attendance performance and in-app notifications with configurable thresholds.
- Audit records for business mutations, owner-scoped data, validation, pagination, central API errors and security middleware.

## Requirements

- Node.js **22.16+** (or a current Node 22 LTS), npm 10+.
- MongoDB 7+ **replica set**, or MongoDB Atlas. A standalone `mongod` cannot run the multi-document transactions this application needs.
- Docker Desktop with Compose if using the supplied containers.

## Start locally

Mobile previews inside VS Code use a separate HTTP-only, secure, partitioned session cookie in local development. This applies only to embedded loopback requests; normal browsing and production retain strict first-party cookies and the existing origin/CSRF checks. Login verifies the saved session before opening the workspace. If the browser rejects it, the form keeps its fields and shows an error. Cookie attributes follow [MDN's Set-Cookie guidance](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).

From the repository root:

```powershell
npm ci
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Paste the generated value into `JWT_SECRET` in `.env`. Teachers can create an account using **Create an account / إنشاء حساب** without running the seed command. Passwords need at least 12 characters and at most 72 UTF-8 bytes. For an optional initial administrator, configure `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_NAME`, then run `npm run seed`. The seed does not reset existing passwords or create fictional business records.

You can run without Docker. In **Terminal 1**, start a real local MongoDB replica set:

```powershell
npm run db:local
```

Wait for `MongoDB is ready` and leave that terminal open. This development helper downloads the MongoDB binary on first use if needed and stores your database in the ignored `.data/mongodb` directory. Stopping and restarting the command preserves your records. It binds only to `127.0.0.1:27018`, allowing an installed standalone MongoDB service to keep using port 27017. Set the following in your `.env` for this helper:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27018/tutor?replicaSet=rs0&directConnection=true
```

This helper is for local development; use a secured MongoDB deployment for production. The Docker option below uses port 27017 and the original URI from `.env.example` instead.

In **Terminal 2**, from the repository root:

```powershell
npm run dev
```

Alternatively, if Docker Desktop is installed, start MongoDB and wait until healthy:

```powershell
docker compose up -d mongo
docker compose ps
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Create your teacher account, or sign in with an existing account. Optional seeded administrators use their configured `.env` credentials. The API runs on port 4000. Vite proxies `/api` to `127.0.0.1:4000`, so the browser uses same-origin cookies. In development, `localhost` and `127.0.0.1` are both accepted on the configured frontend port. Cookies belong to the hostname used to log in, so switching hostnames requires logging in again. Production requires the exact configured frontend origin. Vite stops if port 5173 is occupied instead of silently moving to another port.

You can also use an existing replica set or Atlas and set `MONGODB_URI` accordingly. Server startup verifies replica-set/transaction support. For the supplied Docker MongoDB, `directConnection=true` in the local URI permits connections from the host while its replica member is advertised as `mongo:27017` inside Docker.

Run each service separately:

```powershell
# Terminal 1, repository root
npm run dev -w backend
# Terminal 2, repository root
npm run dev -w frontend
```

## Full Docker setup

Configure `.env` as above. For local HTTP, keep `NODE_ENV=development` and `DOCKER_FRONTEND_ORIGIN=http://localhost:8080`.

```powershell
docker compose up -d --build
# Optional, only when provisioning an administrator from .env:
docker compose exec api node backend/dist/seed.js
```

Open [http://localhost:8080](http://localhost:8080). Nginx serves the SPA and reverse-proxies `/api`. MongoDB stores data in the `mongo_data` volume. `docker compose down` retains that volume. All published ports bind to loopback. Compose provides a **local single-node replica set**, not a public database deployment.

For production, put the frontend and `/api` behind a trusted HTTPS reverse proxy, set `NODE_ENV=production`, set both origin variables to the exact HTTPS browser origin, and set `TRUST_PROXY=1` only when there is exactly one trusted proxy that overwrites forwarded headers. Production cookies use `Secure`, `HttpOnly`, and `SameSite=Strict`. Use a secured private MongoDB replica set/Atlas, TLS, database authentication, restricted network access, strong unique secrets, backups and monitored restore procedures. The local Compose database intentionally has no authentication and must remain private. Staff accounts can be provisioned administratively; each account currently owns an independent workspace.

Build/run the compiled backend:

```powershell
npm run build
npm run test:e2e
npm run start -w backend
```

Serve `frontend/dist` with the provided Nginx config or an equivalent SPA fallback and `/api` proxy. Vite preview is for checking a build, not a production server.

## Code style

The project uses four-space indentation (`tab_width = 4`), with Allman braces for functions and control-flow blocks. Object literals and short imports remain compact. TypeScript/JavaScript formatting uses dprint because Prettier cannot enforce Allman braces.

```powershell
npm run format
npm run format:check
```

The rules live in `.editorconfig`, `dprint.json` and `.prettierrc.json`. VS Code users can select the dprint formatter for TypeScript/TSX.

## First-use workflow

### Ready-to-try demo account

With MongoDB running, run `npm run seed:demo` from the repository root. This creates a separate teacher account with two groups of five students, two individual students, reusable plans, current and expired subscriptions, renewal history, completed/today/upcoming/cancelled lessons, attendance decisions, linked makeup lessons, credit adjustments and paid/partial/unpaid invoices with installments. The records are real MongoDB records scoped to this demo teacher; your existing account is not populated or changed.

The command generates a password, saves the login in ignored `.env.demo`, and prints the demo email/password. Sign in normally at `/login`. Re-running the command preserves the demo account and any changes you made; it does not delete or recreate the dataset. The normal administrator seed and public registration still start with empty workspaces.

1. Add a student and their guardian details.
2. Open their profile → **التسجيل والاشتراكات** → create an individual subject enrollment or join a group.
3. Create a subscription for that enrollment. Its opening credit grant and invoice are created together.
4. Schedule an individual or group lesson. Each active group student gets their own attendance record.
5. Complete the lesson and save each student's attendance. For absent/excused students, explicitly select whether to deduct.
6. Schedule makeup from the absence record when appropriate. Default makeup deduction follows the original charge decision; manual overrides are available.
7. Record payments and allocate each installment to one or more invoices. Review reports/alerts and renew subscriptions as new periods.

## Business conventions

- **Money is stored and exchanged as integer minor units**: `80000` means EGP 800.00. Forms accept normal currency amounts and convert at the API boundary. Currency configuration changes display only; it never converts existing money.
- Dates are ISO-8601 UTC instants. Forms/calendars interpret local input in the configured timezone, default `Africa/Cairo`. Weekly recurrences preserve wall-clock time across daylight-saving changes. Subscription end dates from the UI include the full final local day.
- Monthly quotas are mandatory. A term's `quota: null` is unlimited; its lessons are still recorded and counted in the ledger. Unlimited remaining balance is represented as `null`.
- Eligibility is determined at the lesson's scheduled instant, not the date attendance is entered. An expired subscription does not block another group member. A charge needs a subscription valid at that lesson's date. Credit exhaustion can be explicitly overridden; missing/expired coverage requires an appropriate subscription.
- Cancelled lessons refund their debits. Existing ledger entries and invoice/payment history cannot be deleted through the API. Cancelled pending makeups can be replaced; completed makeups cannot be duplicated.
- Subscription renewals must follow the previous period and never overlap another active period for the same enrollment. With carryover enabled, positive remaining credits move immediately at renewal creation, with matching ledger entries in both periods. For early renewals, create the renewal after recording all attendance in the previous period.
- Every original absence can have only one scheduled or completed makeup. Changing an absence into presence requires cancelling its active makeup first. Correcting original deduction recalculates default completed makeup charging in the same transaction.
- Invoices are created from subscription price minus discount. Each payment is fully allocated to invoices belonging to its student; overpayments/unallocated funds are rejected. Issued invoice amounts and received payments are immutable in this version. Use an external accounting procedure for refunds; the application does not implement payment refunds or tax invoicing.
- Monthly revenue means **cash receipts in that calendar month**, not accrual revenue. Report payment/session/attendance dates use the selected range; invoice balances are the current snapshot. Group report filters affect lessons and attendance; student filters affect all student records.
- Notifications are refreshed from records when dashboard/notifications are requested. The app polls while open. There is no background messaging service.

## Tests and verification

```powershell
npm run check
npm test
npm run build
```

The integration suite starts an isolated real MongoDB 7 replica set with `mongodb-memory-server`; it does not mock the database. First execution downloads a MongoDB binary (large on Windows) into ignored `.cache/mongodb`. It exercises REST authentication, validation and ownership plus all requested credit/payment cases, duplicates/concurrency, reversals, makeup reconciliation and CSV safety. It never uses your configured business database. `test:e2e` uses installed Google Chrome in headless mode, a separate disposable MongoDB database, and ports 5187/4017. It creates actual records through the Arabic UI, checks persistence after reload, opens every main module, and checks mobile navigation and page width. Test screenshots/traces go into ignored `test-results/`. No test account is inserted into the real database.

## Structure

```text
frontend/src/
  components/   Shared accessible UI, RHF/Zod forms, domain forms
  pages/        Dashboard, students, groups, subscriptions, sessions,
                payments, reports, settings, notifications, credit ledger
  layouts/      Responsive RTL navigation and application shell
  context/      Authentication and toast providers
  hooks/        TanStack Query data and mutation helpers
  services/     Cookie-authenticated REST client
  types/        Frontend API types
  utils/        Cairo-aware date and minor-unit money formatting
backend/src/
  config/       Validated environment and database connection
  models/       14 Mongoose collections, indexes and constraints
  controllers/  Auth and owner-scoped resource operations
  services/     Transactions, credits, attendance, renewals, payments, analytics
  routes/       REST endpoint registration
  middleware/   Cookie auth, CSRF origin protection, central errors
  validators/   Strict Zod request schemas
  utils/        Error and transaction helpers
  app.ts        Express app (also used by integration tests)
  server.ts     Startup, index initialization, graceful shutdown
  seed.ts       Idempotent administrator/settings initialization
backend/tests/  REST + real MongoDB integration suite
docs/API.md     API reference and request examples
docker-compose.yml
.env.example
```

See [API documentation](docs/API.md). Operational deployments should back up the replica set and test restoration regularly; no backup scheduler is installed by this repository.

Technical references: [Mongoose transactions](https://mongoosejs.com/docs/8.x/docs/transactions.html), [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions/).

## Parent follow-up and safe corrections

Open **Collection → choose a student → Parent summary** (التحصيل ← الطالب ← ملخص لولي الأمر). The latest completed cycle opens automatically, or the latest open cycle if there is no completed one. Choose a different cycle, the current month, or a custom date range. The Arabic/English message lists dated completed, absent, postponed, cancelled and makeup lessons. Preview it and select **Copy message**. No amounts, payment requests or private teacher notes are included, and the application does not send the message. The same action is available from the student profile and expanded cycle details.

**Review attendance** corrects an older completed notebook attendance with a reason. Credit reversals preserve the original history. If a paid lesson cycle loses an attendance, its receipt stays recorded and its missing lesson remains available; collection pauses until the cycle completes again. An unpaid incomplete cycle has its invoice voided until completion. Linked makeup corrections keep at most one charge across the original lesson and its makeup chain. Historical term corrections use an existing term covering that lesson, rather than assigning it to a different term.

**Correct receipt** reverses the entire selected payment with a reason while retaining the original receipt, allocations and audit history. Record a replacement receipt if needed. Balances and revenue exclude reversed receipts.

All scheduled lessons share overlap checks, including weekly plans, individual additions, rescheduling and the legacy calendar. Open **Edit appointment** to postpone a lesson or cancel this and following scheduled occurrences. A postponed lesson offers **Schedule makeup**, keeping its original record and link. Existing student profiles can be selected when creating a notebook or adding a group member.

## Local backups

While the API server is running, it saves one local backup per UTC day and checks hourly for a missing daily copy. The latest 14 copies per teacher are kept in the ignored `.data/backups/<teacher-id>` folder. Override the folder with `FAMILO_BACKUP_DIR` if needed. **Settings → Backups** also saves or downloads a copy and previews restoration from a stored copy or an uploaded JSON file (maximum 20 MB).

Restoration requires explicit confirmation, validates ownership, references and payment balances, and replaces only that teacher's business records in one transaction. A recovery backup of the current data is saved first. Login credentials and the existing audit log are retained. Backups contain student information but exclude passwords, JWT secrets and login sessions. Download a copy to another device: the local folder is on the same machine as the database.

## Simple teacher demo and flexible attendance

Run `npm run seed:simple` to create a separate **teacher** account with a small sample workspace: Omar and Layla in one mathematics group, plus Adam with individual English lessons. The generated login is saved in the ignored `.env.simple-demo` file and printed by the command. Existing accounts are preserved, and rerunning the command preserves work already done in this demo. See [the Arabic walkthrough](docs/TRY-FAMILO.md) for starting balances and a test sequence.

Students need only a familiar short name. Their phone, guardian contacts, email, address, notes and explicit registration date are optional. A missing registration date is filled automatically. Teacher account security requirements remain the same.

Teachers can confirm scheduled lessons before their start time and enter future or earlier notebook lessons. An open cycle accepts dates entered in any order. Confirming is an explicit attendance decision: merely scheduling still does not count. On lesson-cycle completion, the invoice becomes collectible immediately even when the teacher has confirmed a future appointment; the dated lesson history keeps the selected lesson dates. Makeup links, ownership and duplicate-count protection are retained.

After saving attendance, a compact summary shows every student's attendance status, completed lesson count, quota and remaining lessons. Unlimited terms show their recorded count. Copy a separate friendly message for one parent or all messages together; there is no automatic sending and no financial demand. Close the summary with **Done, thank you**. The saved summary is a snapshot of that save, so an idempotent retry cannot show totals from later lessons. The dated parent attendance report also includes future-dated lessons that the teacher has explicitly marked completed, while excluding unconfirmed appointments.

Loopback development sessions continue fetching their local API when the browser reports an offline Internet connection, so a saved student still appears in the list. Production hosts retain the normal online query policy.

## Clearer register, Saudi time and reports

The main destinations are now **Lesson register / سجل الحصص** and **Revenue / الإيرادات**. Nonessential promotional hints were removed; guidance stays close to the action it explains. New workspaces default to Saudi Arabia time (`Asia/Riyadh`), displayed as **السعودية — الرياض**, with friendly country/city choices in Settings.

A group or individual record can contain multiple subjects. The schedule editor, weekly planner and manual lesson form accept these subjects and lesson duration, including 90 minutes. They remain **one lesson and one attendance credit**, as agreed. Older single-subject records remain supported.

Daily schedule cards have a **Lesson options / خيارات الحصة** menu. Postponing asks for the replacement time in the same form, or lets the teacher explicitly choose it later. Original postponement and replacement booking commit together; conflicts roll everything back. Completed lessons can have a linked makeup without counting the original attendance twice. Invoice allocations display group/cycle/date labels instead of database ID suffixes.

Reports use four summary cards, a revenue chart, an attendance chart and three detail categories. Presets cover today, this week, this month and last month; custom filters include dates, student and group, with the active scope visible. Group revenue is calculated from matching invoice allocations, even when a receipt covers multiple groups. Current dues exclude void or paused invoices; attendance rates use completed lessons. Exports have readable Arabic/English columns and monetary values in the workspace currency.

See [the code map](docs/CODE-STRUCTURE.md) for named model files, separated routers/services and the smaller UI feature components. Code uses four spaces and Allman braces for functions/control flow, while compact imports and object expressions stay concise.
