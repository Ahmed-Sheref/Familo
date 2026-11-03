# Verification — 3 November 2026

The application was verified locally on Windows with Node.js 22.16, an actual isolated MongoDB 7 replica set, and headless Google Chrome.

The current teacher workflow is **notebook → mark attendance → complete a lesson cycle → collect full/partial payment**. Integration coverage includes per-student cycle completion, postponements, linked makeup chains, simultaneous retries, future-date and out-of-order attendance, independent new cycles, term renewal, frozen cycle pricing, unpaid undo and paid-cycle protection. The existing demo account was verified against the running frontend on port 5173: two groups, five notebook rows per group, Arabic/English, a working PNG logo, no browser errors, and no mobile page overflow.

Visual evidence: `test-results/familo-notebooks-demo-desktop.png`, `familo-notebook-demo-desktop.png`, `familo-notebook-demo-mobile.png` and `familo-notebook-demo-mobile-en.png`. Full browser tests use a separate temporary Mongo replica set and do not change real workspaces.

| Check                                                     | Result                                                                                                                                         |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript checks / production builds for both workspaces | Passed                                                                                                                                         |
| REST + MongoDB integration and origin-policy suite        | 88 passed                                                                                                                                      |
| Browser workflow                                          | 24 passed, including inline weekly booking, repeat-week conflicts, lost-response retry, midnight conversion, attendance and student collection |
| Desktop and 390px mobile visual review                    | Passed                                                                                                                                         |
| npm dependency audit after upgrades                       | 0 known vulnerabilities                                                                                                                        |
| Docker image builds and Compose startup                   | Not run: Docker is not installed on this host                                                                                                  |
| Docker-free local database startup                        | Passed: transactions, occupied-port handling, and data retained across restart                                                                 |

The integration suite covers the requested subscription, attendance, absence, makeup, group, renewal, partial-payment, cancellation, idempotency and unlimited-term cases. Additional checks cover write concurrency, insufficient-credit rollback/confirmation, reversals, completed-makeup reconciliation, carryover, invoice allocation atomicity, owner isolation, authentication, CSRF origin checks, CSV formula protection, expired group eligibility, and Cairo daylight-saving recurrences.

The browser workflow signs in, creates a student and enrollment, grants eight subscription credits, completes a lesson and verifies seven remaining credits, records EGP 300 against an EGP 800 invoice, and confirms the EGP 500 outstanding balance through the real API. It reloads to check persistence, opens every main module, changes settings, downloads a report, and checks mobile navigation and page width. No browser JavaScript errors were reported.

Browser fixtures use a separate disposable database and test-only account. Automated tests do not seed their fixtures into the application database. Running `npm run seed:demo` explicitly creates a separate demo teacher and synthetic business records in that teacher's workspace. Normal startup still requires a configured `.env`, a running MongoDB replica set/Atlas, and a teacher-created account or an optional seeded administrator.

The project can now start its own persistent development replica set with `npm run db:local` on port 27018. A subsequent startup check verified the actual administrator from `.env` through the running frontend proxy: login page 200, database health 200, login 200, and authenticated `/api/auth/me` 200. The temporary administrator password and JWT secret were saved only to ignored environment files and were not printed in logs.

A regression check reproducing the rejected `http://127.0.0.1:5173` origin now passes with the configured administrator. Local development accepts equivalent loopback hosts on the same protocol and port, while production keeps exact-origin checks. Headless Chrome verifies login at `127.0.0.1` as well as the complete existing workflow at `localhost`.

Screenshots and CSV downloads are generated under ignored `test-results/`. Build output contains harmless upstream Zod comment-annotation warnings; both builds complete successfully. Deployment, TLS, production database access and operational backups have not been exercised in this environment.

The FAMILO usability regression verifies teacher self-registration, validation corrections, Arabic/English switching with RTL/LTR, translated content across every main module, retained login fields after switching browser tabs, student draft restoration after closing/reopening a form and after page reload, explicit draft cancellation, no password in session storage, deferred insights, and mobile LTR navigation. Existing numeric-loopback login and the full student/subscription/attendance/payment workflow continue to pass.

Demo provisioning was verified both in the isolated integration suite and against the local application in Chrome. The created account contains 12 students, 2 groups, 13 subscriptions/invoices, 21 lessons, 12 payments and 59 credit transactions. The live browser check confirmed successful login, 12 visible students, 2 visible groups and 3 lessons today. Integration checks verify renewal history, independent and unlimited credit balances, no double makeup charge, invoice/payment consistency, preservation of demo edits on rerun, and refusal to populate an existing non-demo account. Demo credentials are stored in ignored `.env.demo`.

Embedded authentication regression: the test serves a real local parent on 127.0.0.1 with the app on localhost. It reproduces the old strict-cookie behavior (login 200, next authenticated request 401), then verifies isolated partitioned-cookie login, reload and logout. A separate rejected-session test verifies that the email and password remain in memory and an explicit error appears. Production cookie policy cannot be enabled for preview by a request header. The real demo workspace also passed embedded login and reload without data changes.

Weekly planner verification: creating three weekdays with two repeats produces six appointments and no charges; identical replay remains safe after recording attendance. Overlaps in draft slots or later repeat weeks roll back the entire batch. DST cases preserve wall-clock time. Browser coverage adds three weekdays in one step, verifies 12:30 PM and 12:30 AM as 12:30 and 00:30 in stored times, saves the plan, confirms attendance from the daily schedule, and checks mobile overflow.

## Parent follow-up and corrections

The new REST/transaction tests verify single/repeated schedule collision rollback, linked scheduled makeup completion, postponement/cancellation, existing-student ownership and duplicate membership, receipt reversal retries and revenue, older attendance corrections after full payment, reopened paid cycle reuse, unpaid invoice reactivation, stale attendance versions, and makeup charge transfer without double counting. Arabic/English parent summaries include dates and postponed/makeup statuses while excluding financial fields and internal notes.

Daily backup tests create one copy per day, download and validate it, restore a non-empty notebook and credit ledger after intervening changes, preserve the audit event, and reject foreign or broken references. Unit/integration and browser backups use dedicated temporary filesystem folders, in addition to disposable databases.

Browser coverage adds actual clipboard copy, automatic latest-cycle selection, explicit cycle selection, Arabic/English message text, 390px mobile layout, older paid attendance correction, receipt reversal, existing-student notebook creation, postponement, linked makeup scheduling and future cancellation. The restore UI previews an uploaded snapshot, requires its checkbox confirmation, restores it and keeps the login account usable. All **14 browser tests** and **79 backend tests** passed.

The real local demo workspace was separately reviewed without changing its business records: 13 student profiles, a valid backup preview, parent-summary rendering on desktop/mobile, and zero browser JavaScript errors. Screenshots: `test-results/familo-demo-parent-summary-desktop.png`, `familo-demo-parent-summary-mobile.png`, `familo-parent-summary-desktop.png` and `familo-parent-summary-mobile.png`. No real workspace was restored during verification.

## Teacher home and a smaller demo

The current landing page is the six-card teacher home. Browser tests cover both numeric-loopback and embedded-preview logins returning home, home-to-schedule navigation, 12-hour weekly planning, optional student phone/guardian details, a short student name, future notebook and scheduled attendance, group absence accounting, per-student clipboard messages, immediate collection after a future-dated cycle is completed, individual feedback, language switching and mobile navigation.

REST/transaction coverage verifies immutable progress snapshots on retries after later lessons, per-student group counts, non-counting makeup feedback, future/out-of-order lessons and cycle dates, and a new simple-demo seed that cannot alter another teacher or duplicate seeded work. Integration request-limit stores are reset between isolated fixtures; production request limits are unchanged.

The real simple demo was reviewed without recording additional lessons: **3 students**, **1 group**, **1 individual notebook**, progress **Omar 2/3, Layla 1/3, Adam 1/2**, two scheduled lessons on its creation day, enabled early attendance controls, valid backup preview, and no console errors. Visual review passed at 1440px, 820px and 390px, in Arabic/English. Evidence includes `test-results/familo-simple-home-desktop.png`, `familo-simple-home-mobile.png`, `familo-simple-home-mobile-en.png`, `familo-group-progress-mobile.png` and `familo-individual-progress-mobile-en.png`.

The home/attendance browser test also dispatches an offline event while saving a student and verifies the saved profile appears through the local API. Postpaid subscription rows show the quota and completion state, omit the internal open-ended sentinel date, and open the notebook instead of offering legacy renewal or manual credit adjustments.

## Clarity, timetable actions and the source refactor

Added transaction tests for a 90-minute, three-subject lesson counting once; atomic postponement with preserved content/duration; whole-series conflict rollback; weekly material persistence and retry rejection; group revenue prorated through invoice allocations; prior-period comparison; readable CSV exports; and Saudi defaults for new teachers. The original business-rule suite remains intact after separating 16 model definitions, domain routers/services, register forms and revenue components.

Browser coverage exercises direct daily actions, choosing a new postponement time without leaving the schedule, makeup/replacement linkage, cancellation, three-subject entry, attendance counters, readable allocation descriptions, Saudi Settings labels, actual revenue/attendance figures, group filters, CSV amounts, mobile chart layout and English labels. Test fixtures reset rate-limit stores through middleware hosted only by the disposable Vite test server; production limits and routes are unchanged.

Visual evidence: `test-results/familo-reports-desktop.png`, `familo-reports-mobile-en.png`, and `familo-postpone-with-new-time.png`. Images use the isolated test database; no generated revenue is inserted into real teacher accounts for visual review.

## Production deployment and mobile timetable

Azure runs the API as `familo-api` under PM2, listening on loopback port 4001. Nginx serves its dedicated `/familo/api/` path through the existing HTTPS hostname. The frontend at `https://familo-chi.vercel.app` proxies `/api` to Azure. Atlas database `familo_prod` passed its replica-set/transaction check. Both PM2 applications remained online, and PM2 startup persistence was verified.

Production browser verification passed registration, secure HTTP-only Strict cookies, session reload, group/student creation, attendance and cycle counters, a receipt and paid invoice, report rendering on desktop/mobile, backup export/preview/disk storage, fresh mobile login, logout and rejection of a foreign Origin. The temporary deployment-check owner, its 24 business records and its own backup directory were removed; the real account was preserved.

Mobile timetable editing uses the same seven-day agenda as weekly viewing. The booking form opens within a day and keeps existing appointments visible. Isolated browser coverage includes 390px and 320px widths, compact Gregorian/Hijri dates, draft removal, six saved sessions across two weeks, inline editing, Arabic/English, and no horizontal page overflow.

## Complete mobile review and direct student booking

Mobile navigation labels have independent centered rows beneath their icons. General data tables become labeled cards on phones, while the lesson register keeps its specialized layout. Forms use touch-sized controls and readable text, with a full-width search field and consistent action buttons. The layout audit visits 17 routes at 320px, 390px and 768px in Arabic and English, checks icon/text centers and horizontal overflow, and inspects group dialogs.

A real UI test creates a student from Students, books four individual sessions over two weeks without a duplicate student or mandatory subject, and records one attendance credit. It also creates a group with a name alone, edits it to two subjects, adds the existing student from the booking form, and saves the schedule without starting a paid cycle. Integration tests cover unlimited capacity, retaining explicit capacity limits, and inheritance of group subjects.

## One weekly workspace for viewing and editing

Weekly viewing and editing share `WeekAgenda`. Each day displays all existing appointments and an inline add button. A teacher chooses the group/student once, selects several weekdays, and sets a different 12-hour time for each day. The form shows existing bookings, matching free-time suggestions and specific conflicts, including later repeat weeks and lessons spanning midnight. Drafts appear in their days, can be edited or removed, and save through one fixed mobile action bar. Recurrence defaults to the current week. Individual or following-series edits keep their attendance and revision protections.

The complete 24-test browser run passed. The new workspace scenarios verify three different weekday times, existing-booking visibility, later-week conflict correction, six records saved once, inline series editing, unsaved-work protection and retrying after a committed save loses its response without creating duplicate lessons. The fitted monthly view opens a day's lessons directly; the week shortcut opens the same workspace. Visual evidence includes `test-results/familo-inline-week-add-mobile.png`, `familo-inline-week-drafts-mobile.png`, `familo-inline-week-mobile-en.png`, `familo-month-fitted-mobile.png` and `familo-month-fitted-mobile-en.png`. These checks use the isolated test database.
