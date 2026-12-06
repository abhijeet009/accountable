# Plan: building the Accountable MVP

This plan builds what `docs/intent.md` asks for, as specified in `docs/spec.md`. The design reference is mockup C, Command (`docs/mockups/c-command.html`), plus the screens in `docs/design/`. The stack is in `docs/TECH_STACK.md`. No code has been written yet.

The plan has four sections: **Files that change**, **Order of work** (in phases), **Risks** and **Proof**. Section 5, **Traceability**, maps every ID in the spec to its phase and its proof.

---

## 1. Files that change

Every file is new unless it is marked *(changed)*.

### Repo root
| File | Purpose |
| --- | --- |
| `package.json` | npm workspaces (`frontend`, plus `e2e`). Scripts: `dev`, `test`, `seed`, `gen:api` |
| `package-lock.json` | Locked Node dependencies |
| `pyproject.toml`, `uv.lock` | Python 3.12 project: FastAPI, Uvicorn, SQLAlchemy, Pydantic, pytest, httpx |
| `.gitignore` *(changed)* | Ignore `data/`, `test-results/`, `playwright-report/` and `.venv/` |
| `scripts/dev.mjs` | Starts the backend and the frontend together and prints the URL to open. Uses Node's `child_process`, so it works on Mac, Linux and Windows |
| `scripts/test.mjs` | Regenerates the API types and type-checks the frontend, then runs Vitest, pytest and Playwright. Fails if any step fails, so frontend and backend drift breaks the build |
| `scripts/gen-api.mjs` | Writes the backend's API description to a file and generates `frontend/src/lib/api-types.ts` from it, without needing a running server |
| `scripts/seed.mjs` | Asks for confirmation (skipped with `--yes`), then runs the Python seed. Passes `--large` through |
| `playwright.config.ts` | Uses the installed Google Chrome (`channel: 'chrome'`) at 1440 × 900. Its `webServer` entry starts the app on its own ports with a temporary database |

### How the code is organized

Code is grouped **by area, not by layer**. Each area of the CRM has one backend module and one frontend folder. A change to deals, for example, stays in `backend/crm/deals.py` and `frontend/src/features/deals/`. The intent says Accountable will grow into a Business OS that includes ERP, so the CRM gets its own `crm/` folder. Later areas such as `invoicing/` or `inventory/` sit beside it, without reorganizing what exists.

Rules for keeping it simple:
- **One file per area to start.** A backend area module holds its Pydantic models, queries, business rules and FastAPI routes. A file becomes a package only when it passes about 400 lines, and the package keeps the same import path.
- **Plain functions.** There are no repository or service classes, no dependency injection container and no shared "base CRUD" layer. Four record types don't justify them.
- **One shared helper per side, and only because three tables use it:** `crm/listing.py` (search, sort and paging) in the backend, and `ui/DataTable.tsx` in the frontend.
- **General UI lives in `ui/`, and CRM-specific parts live in their feature.** For example, `Dialog` is in `ui/`, while `Timeline` is in `features/activities/`.

Choices now that make later steps cheap:
- **A database URL, not a file path** (`ACCOUNTABLE_DATABASE_URL`, default `sqlite:///data/accountable.db`). Queries use SQLAlchemy Core only, and search uses `ilike`, so moving to Supabase Postgres later is a settings change. Only the SQLite foreign-key setting is specific to SQLite, and it's switched on only when the URL is SQLite.
- **Connections come from a FastAPI dependency** (`Depends(get_conn)`) with one transaction for each request. Adding sign-in later means adding one more dependency, not rewriting routes.
- **TypeScript API types are generated** from FastAPI's API description with `openapi-typescript`, instead of being written by hand. This keeps the frontend and backend from drifting apart.
- **All tables are in `db.py`.** That makes adding Alembic migrations later a single step.

Left out on purpose: migrations (to be added with the first change to an existing table once there is real data to keep), API versioning, and any plug-in or module system for future areas.

### Backend (`backend/`)
| File | Purpose |
| --- | --- |
| `__init__.py` | Package marker |
| `main.py` | Creates the FastAPI app, includes each area's router under `/api`, and formats validation errors as `{ "errors": { field: message } }` with status 422 |
| `config.py` | Settings from the environment: `ACCOUNTABLE_DATABASE_URL`, and `ACCOUNTABLE_TODAY` for tests. `today()` and `now()` in local time are the only place the app reads the clock (BR-11) |
| `db.py` | The engine, all SQLAlchemy Core tables and indexes (organizations, contacts, deals, activities, stage_changes), turning on SQLite foreign keys, and the `get_conn` dependency |
| `seed.py` | Sample data relative to today (spec section 1.6). `--large` creates about 1,000 organizations, contacts and deals and 5,000 activities. It is also called when the database is new (FR-71) |
| `crm/__init__.py` | Collects the CRM routers into one `router` for `main.py` |
| `crm/listing.py` | Shared search (`ilike` across the columns shown), sorting and paging for the three tables |
| `crm/organizations.py` | Models, listing with counts, create/read/update/delete, delete impact and delete rules (BR-10 for organizations), routes |
| `crm/contacts.py` | The same for contacts, with the status filter and counts for each status, and BR-10 for contacts |
| `crm/deals.py` | Stage rules BR-1 to BR-6 and BR-8, the late flag, positions, the pipeline board and totals, moving a card, BR-10 for deals, routes |
| `crm/activities.py` | Activities and follow-ups (BR-7, BR-9), the timeline that merges activities and stage changes, the activity feed, routes |
| `crm/dashboard.py` | The six key figures, 6-month series, funnel and follow-ups as SQL aggregates, routes |
| `tests/conftest.py` | A temporary database for each test, a fixed "today", and an API test client |
| `tests/test_*.py`, `tests/crm/test_*.py` | Backend unit tests (see Proof) |

### Frontend (`frontend/`)
| File | Purpose |
| --- | --- |
| `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` | Vite, React and TypeScript setup. Vite forwards `/api` to the backend |
| `src/main.tsx` | Entry point with the TanStack Query provider |
| `src/router.tsx` | All routes (FR-2), the page shell with the sidebar, and the NotFound page (FR-3) |
| `src/styles/tokens.css`, `global.css` | Design tokens from `docs/design/styles.css` (mockup C), plus `@fontsource` font imports (NFR-4) |
| `src/lib/api.ts` | A small typed fetch client that turns 422 responses into errors for each field |
| `src/lib/api-types.ts` | Generated from the backend's API description by `npm run gen:api`. Never edited by hand |
| `src/lib/format.ts` | Formats money, compact money, dates, percentages and relative times (spec section 1.5) |
| `src/ui/` | General UI only: `Sidebar`, `PageHeader`, `Dialog`, `ConfirmDelete`, `DataTable` (TanStack Table in manual mode, with its search box and paging built in), `Field`, `RecordPicker`, `Toast`, `Icon`, `Shortcuts` (the provider, the list and the on/off switch, FR-5) |
| `src/features/organizations/` | `OrganizationsPage`, `OrganizationPage`, `OrganizationForm`, `schema.ts` (Zod), `api.ts` (query hooks) |
| `src/features/contacts/` | `ContactsPage`, `ContactPage`, `ContactForm`, `schema.ts`, `api.ts` |
| `src/features/deals/` | `DealsPage`, `DealPage`, `DealForm`, `schema.ts`, `api.ts`, `stages.ts` (names, usual probabilities, colors), `Tags.tsx` (stage, status and late tags) |
| `src/features/deals/pipeline/` | `PipelinePage`, `Board` (dnd-kit, columns and cards), `MoveToMenu`, `board.ts` (local move and rollback logic) |
| `src/features/activities/` | `Timeline`, `Composer`, `api.ts` |
| `src/features/dashboard/` | `DashboardPage`, `charts.tsx` (revenue line, deals-won bars and funnel in Recharts, each with a text alternative), `api.ts` |
| `src/**/*.test.ts(x)` | Frontend unit tests, next to the code they test (see Proof) |

### End-to-end tests (`e2e/`)
| File | Purpose |
| --- | --- |
| `fixtures.ts` | Resets the test database to the seed before each file, fixes the browser clock to the same "today" as the backend, and fails a test on any console error or warning |
| `*.spec.ts` | One file for each area (see Proof) |

### Docs
| File | Purpose |
| --- | --- |
| `docs/STATUS.md` *(changed)* | How to install, run, test and reseed, and what's done |
| `docs/plan.md` | This file |

---

## 2. Order of work

Each phase ends with the app still working and `npm test` passing. Each phase is a commit point. Backend rules come before the screens that depend on them, so each screen is built on tested behavior.

### Phase 0: Scaffolding and tooling
- Set up the root `package.json` with workspaces and scripts, `pyproject.toml` with uv, and the Vite React app. Create the folders from section 1 (`backend/crm/`, `frontend/src/ui/`, `frontend/src/features/`).
- Write `scripts/dev.mjs`, `scripts/test.mjs`, `scripts/seed.mjs` and `scripts/gen-api.mjs`.
- Set up the Playwright config to start its own servers with a temporary database.
- Add one placeholder test each for Vitest, pytest and Playwright.
- **Done when:** `npm run dev` serves an empty page from the frontend and a `/api/health` response from the backend, and `npm test` runs all three test suites green on a clean checkout.

### Phase 1: Data model, rules and seed (backend only)
- Write `config.py`, and the tables, indexes and `get_conn` in `db.py`.
- Write the functions in each `crm/` module, with each record's rules in its own module: BR-1 to BR-6 and BR-8 in `deals.py`, BR-7 and BR-9 in `activities.py`, and BR-10 split across the organization, contact and deal modules.
- Write `seed.py` with the sample data, `--large`, and the automatic seed when the database is new.
- **Done when:** pytest covers every business rule and the seed's guarantees (every status, every stage, late deals, overdue and coming-up follow-ups, 6 months of wins).

### Phase 2: API
- Add the routes to each `crm/` module for every endpoint in spec section 2.5: listing with `q`, `sort`, `dir`, `page` and `status`/`stage`; delete impact; `POST /deals/{id}/move`; timeline; dashboard; activity feed.
- Return validation errors as 422 with a message for each field.
- Generate `api-types.ts` with `npm run gen:api`.
- **Done when:** API tests pass for every endpoint, including validation, paging, search, deletes and the dashboard figures checked against hand-calculated seed values.

### Phase 3: Frontend shell and design system
- Add `router.tsx`, `lib/api.ts`, `lib/format.ts`, the tokens and bundled fonts, and the general `ui/` parts: Sidebar with tooltips, PageHeader, Dialog, Toast, Icon and Shortcuts with its on/off switch.
- Add the page title for each screen and the NotFound page.
- **Done when:** every route renders a page with one `h1`, the sidebar works by keyboard, and axe passes on the empty screens.

### Phase 4: Tables, forms and delete
- Build `ui/DataTable`, then the Organizations, Contacts and Deals pages in their feature folders:
  - search, sort and paging on the server
  - the status filter with counts on Contacts
  - the Late tag on Deals
- Build each feature's form with its `schema.ts` (Zod), backend 422 errors shown at the field, the stage filling in the probability (FR-24), and searchable pickers.
- Build the delete confirmation with impact counts, and the toasts.
- **Done when:** the e2e tests for success criteria 2 and 3 pass (add, search, sort, edit and delete for each record, kept after a reload and a restart).

### Phase 5: Record pages, timelines and activities
- Build the organization, contact and deal pages (stepper, figure strip, red close date when late).
- Build `features/activities/` (Composer, and the Timeline with stage-change entries).
- Add editing and deleting activities, and marking follow-ups done.
- **Done when:** the e2e tests for success criterion 5 pass, including an activity logged on a deal appearing on the main contact's timeline (BR-7).

### Phase 6: Pipeline
- Build `features/deals/pipeline/` from `GET /api/pipeline`, with column headers, the board totals and the share bar under the header.
- Add dnd-kit sortable columns that update the screen first and roll back if the save fails.
- Add the keyboard sensor with announcements, the "Move to" menu (`M`), "Add deal" in each column, and scrolling inside each column.
- Late cards follow mockup C: a Raspberry bar and a red "LATE" date.
- **Done when:** the e2e tests for success criterion 4 pass for both the mouse and the keyboard, and the order is kept after a reload.

### Phase 7: Dashboard
- Build the strip of six key figures, the revenue line with the current month in Marigold, the horizontal deals-won bars, the funnel, the follow-ups table and the recent activity table with "View all".
- Add the header actions (`/`, `L`, `N`).
- **Done when:** the e2e test for success criterion 6 passes: its figures match the seed, and marking a deal won or adding a follow-up changes them.

### Phase 8: Performance, accessibility and finish
- Run against the large seed and fix any screen or search over 1 second (indexes, query shape).
- Run axe on every screen and dialog and fix every violation.
- Check for console errors.
- Compare each screen with mockup C and `docs/design/` using Playwright screenshots, and fix what differs.
- Update `docs/STATUS.md`.
- **Done when:** the whole of Proof passes and the manual checks below are done.

---

## 3. Risks

| Risk | Impact | How the plan handles it |
| --- | --- | --- |
| **Dates and "today".** Late deals, overdue follow-ups, the 6-month charts and the seed all depend on today's date, so tests could pass one day and fail the next | Flaky tests, wrong figures around month ends | One `today()` in `config.py`. `ACCOUNTABLE_TODAY` fixes the date in tests. Playwright fixes the browser clock to the same date. The seed uses dates relative to today. There are tests at month and year boundaries |
| **Card order on the board.** Reordering needs a stable `position` within each stage | Cards jump or collide after drags | Positions are spaced integers, and a column is renumbered when the gaps run out, in the same transaction as the move. pytest covers moves to the top, middle and bottom, within a column and across columns |
| **Dragging in Playwright** with dnd-kit can be flaky | Unreliable tests for criterion 4 | Drag in small mouse steps with `page.mouse` and wait for the drop. The keyboard path is tested separately and the "Move to" menu as a third path. The result is checked in the backend, not only on screen |
| **Showing the move before it's saved** can leave the screen different from the database | Totals that are wrong after a failed save | Roll back on error, refetch the board after it's saved, and add an e2e test that fails the request on purpose |
| **Frontend and backend rules drifting apart** (validation, stage probabilities) | Inconsistent errors | The backend is the source of truth and the frontend only checks first. API types are generated, so a changed field fails the type check. The messages come from one table in the spec. Tests on both sides check the same cases |
| **SQLite foreign keys are off by default** | Deleting doesn't unlink, which breaks BR-10 | Turn them on in a connect event when the database is SQLite. Each record's delete function in its `crm/` module applies BR-10. pytest covers each delete case |
| **Performance at 1,000 or more records** with counts on each row | Over the 1-second target | Server paging, aggregate subqueries instead of a query per row, and indexes as in spec section 2.5. The large seed runs in Proof |
| **Accessibility of charts and drag-and-drop** | axe violations, or no keyboard path | Each chart has a text alternative and keyboard focus for its tooltips. dnd-kit announcements, the "Move to" menu and the contrast-checked stage colors cover the board |
| **Single-key shortcuts** (`/`, `N`, `L`, `M`) can conflict with screen readers (WCAG 2.1.4) | Fails the accessibility standard | They're ignored while typing, they can be turned off (FR-5), and `M` only works on a focused card |
| **Running on several platforms** | `npm run dev` fails on Windows | Node scripts instead of shell syntax, `uv run` for Python, and file paths built with `path` |
| **Tests touching the user's data** | Lost data | Tests always set `ACCOUNTABLE_DATABASE_URL` to a temporary file. The test runner refuses to run against the default path |
| **Offline fonts.** The mockups load Google Fonts, and copying that would break offline use | NFR-4 fails | Use only `@fontsource` packages, with a test that blocks external requests |
| **Mockup C and the spec differ in small ways** (FR-52 says the late card has a Raspberry outline, but C uses a Raspberry bar and a red LATE date) | Rework | Follow mockup C, and change FR-52 in the spec in Phase 6 |
| **The structure drifting back to layers or helpers** as the code grows | Harder to change later | Section 1's rules: a new area gets one module and one feature folder, general UI goes in `ui/`, and a file is split only past about 400 lines. Reviewers check new files against them |
| **Usage limits or a long build** | The build stops partway | Small phases with commit points, so a fresh session can carry on from `docs/STATUS.md` |

---

## 4. Proof

`npm test` runs everything below except the manual checks. It must pass before the MVP is called done.

### Backend unit tests (pytest, `backend/tests/`)
| File | What it proves |
| --- | --- |
| `tests/test_db.py` | Tables are created, foreign keys are on, and a new database is seeded automatically. Each change is saved as soon as it is made (FR-73) |
| `tests/test_config.py` | `today()` uses local time, and the month boundaries are right at the start and end of a month and a year (BR-11) |
| `tests/test_test_guard.py` | The test setup refuses to run against the default database path (NFR-7) |
| `tests/crm/test_deal_rules.py` | BR-1 and BR-2 (probability follows the stage and is replaced on the next stage change), BR-3 (close date set on Won and Lost and kept when moved back), BR-4 and BR-5 (open and late), BR-6 (a stage change entry on each stage change, none on a reorder) |
| `tests/crm/test_pipeline_move.py` | Moves within and across columns, positions kept, renumbering, totals returned, open totals leave out Won and Lost. Expected revenue is value × probability ÷ 100, rounded to whole dollars (BR-8). A deal added in a column goes to the top (FR-56) |
| `tests/crm/test_activities.py` | BR-7 (an activity on a deal is linked to its main contact), follow-up done, editing and deleting |
| `tests/crm/test_followups.py` | BR-9 overdue and coming up, including today, day 7, day 8 and done items |
| `tests/crm/test_deletes.py` | Every case in BR-10, plus the delete impact counts |
| `tests/crm/test_listing.py` | Case-insensitive search across each table's columns, sorting in both directions, paging counts, the status filter with counts |
| `tests/crm/test_validation.py` | Each rule and message in spec section 1.4, returned as 422 with a message for each field |
| `tests/crm/test_timeline.py` | Activities and stage changes merged newest first, for contacts and deals |
| `tests/crm/test_dashboard.py` | The six key figures, the 6-month series (including the current month and a year boundary), the funnel and the feed limit, all matching hand-calculated values from a fixed data set |
| `tests/test_seed.py` | The sample data meets spec section 1.6. `--large` creates the stated numbers of records. Reseeding replaces the data |

### Frontend unit tests (Vitest, `frontend/src/`)
| File | What it proves |
| --- | --- |
| `lib/format.test.ts` | `$12,500`, `$1.2M`, `$163K`, `Nov 29, 2026`, `75%` and relative times |
| `features/*/schema.test.ts` | Each feature's Zod schema accepts and rejects the same cases as the backend, with the same messages |
| `features/deals/stages.test.ts` | The usual probabilities and the open and closed stages |
| `features/deals/pipeline/board.test.ts` | Moving a card in local state updates columns and totals, and a rollback restores them |
| `ui/Shortcuts.test.tsx` | Shortcuts fire, are ignored while typing in a field, and stop when turned off |
| `ui/DataTable.test.tsx` | Sorting sets `aria-sort`, and an empty result shows "No results found" with a clear button |

### End-to-end tests (Playwright with the installed Chrome, `e2e/`)
| File | Success criterion | What it does |
| --- | --- | --- |
| `smoke.spec.ts` | 1 | The app opens on the dashboard with sample data on every screen. Every sidebar link works and has a name and a tooltip (FR-1). Each screen has its own URL and page title (FR-2, FR-4). An unknown URL shows "Page not found" (FR-3). Runs at 1280 × 800 as well as 1440 × 900 (NFR-1) |
| `organizations.spec.ts` | 2, 3 | Add, search, sort, edit and delete. Delete shows the impact and keeps the linked contacts and deals. The organization page lists its contacts and deals. Deleting from the organization page goes back to the table (FR-33). Paging shows 25 rows and the count (FR-14) |
| `contacts.spec.ts` | 2, 3 | Add a lead and a customer, filter by status with search, edit and delete. The contact page shows the organization and deals |
| `deals.spec.ts` | 2 | Add with validation errors shown at the fields, then fix and save. Search, sort, edit, delete, and the Late tag. The table shows the columns in FR-15. Choosing a stage fills in its probability (FR-24). The pickers can be searched, have "None", and list the organization's contacts first (FR-23). Esc closes the dialog and focus goes back to the button that opened it (FR-20). A "Deal saved" message appears (FR-22) |
| `persistence.spec.ts` | 2 | Changes are still there after a reload and after restarting the backend. `npm run seed -- --yes` brings back the sample data. Without `--yes`, answering no leaves the data unchanged (FR-72) |
| `pipeline.spec.ts` | 4 | Drag across columns: the stage, probability and totals change, and the deals list shows them. Reorder within a column and reload to check the order is kept. Keyboard move with Space and the arrow keys. The "Move to" menu. Add a deal in a column. Late cards stand out. A failed save rolls back. A new deal added in a column appears at its top (FR-56). A column with more cards than fit scrolls by itself while the board stays the height of the window (FR-57) |
| `timeline.spec.ts` | 5 | Log a note, a call and an email with follow-ups on a contact and a deal. The order is newest first, stage change entries appear, and the activity appears on the main contact's timeline. Edit, delete, and mark done |
| `dashboard.spec.ts` | 6 | The figures match the seed. Marking a deal Won raises revenue won, and a new follow-up appears under coming up. The charts and the funnel render with their text alternatives. Chart tooltips appear on keyboard focus (FR-66). "View all" in recent activity loads more than 10 (FR-65) |
| `console.spec.ts` | 8 | Goes through every screen and dialog and fails on any console error or warning |
| `performance.spec.ts` | 9 | With the large seed, each screen loads and each table search shows results in under 1 second |
| `a11y.spec.ts` | 10 | axe (`@axe-core/playwright`, WCAG 2.2 AA tags) on every screen and dialog finds no violations. One `h1` on each page. Only keyboard is used for a full add, edit, delete and pipeline move. Icons inside buttons are `aria-hidden`, and icon-only buttons have names (NFR-9) |
| `offline.spec.ts` | NFR-4 | Blocks every request outside localhost, and the app still loads with its fonts |
| `visual.spec.ts` | 7 | Takes screenshots of each screen at 1440 × 900 for the comparison with mockup C and `docs/design/`. It is a check by eye, not a pixel-match test |

### Manual checks before the MVP is called done
- **FR-70 and NFR-6:** on a clean checkout, `npm run dev` starts both servers and prints the URL on Mac, and on Linux or Windows. The e2e tests start the servers through Playwright, not `npm run dev`, so this check is needed. The Day 4 CI workflow can run it on more than one platform later.
- **Success criterion 8:** someone uses the app end to end in Chrome like a salesperson would, covering every section and action, looking at each screen, with the console open and showing no errors.
- **Success criterion 7:** compare the screenshots side by side with `docs/mockups/c-command-*.png` and `docs/design/*.png`.
- **Success criterion 11:** a QA pass against the applicable items of the QA checklist, as listed in the intent. Defects are logged in Jira, and sign-off comes only when they are all fixed and retested.

---

## 5. Traceability

Every ID in `docs/spec.md` (11 business rules, 45 functional requirements and 9 non-functional requirements, 65 in all) and the phase and proof that deliver it. The list of IDs was taken from the spec with a search, not typed from memory, so an ID added to the spec later will be missing here until this table is updated. *(added)* marks a test that was missing from the first version of this plan and has been added to section 4.

| Spec ID | Requirement | Phase | Proof |
| --- | --- | --- | --- |
| BR-1 | Usual probability for each stage | 1 | `tests/crm/test_deal_rules.py` |
| BR-2 | Probability follows the stage; a value set by hand is kept until the next stage change | 1 | `test_deal_rules.py`, `pipeline.spec.ts` |
| BR-3 | Won or Lost sets the close date to today; moving back keeps it | 1 | `tests/crm/test_deal_rules.py` |
| BR-4 | Open means any stage except Won or Lost | 1 | `test_deal_rules.py`, `test_pipeline_move.py` |
| BR-5 | Late = open and past its close date; shown in the table, page and card | 1 (rule), 4–6 (screens) | `test_deal_rules.py`, `deals.spec.ts`, `pipeline.spec.ts` |
| BR-6 | A stage change entry on each change of stage, none on a reorder | 1 | `test_deal_rules.py`, `timeline.spec.ts` |
| BR-7 | An activity on a deal is also linked to its main contact | 1 | `test_activities.py`, `timeline.spec.ts` |
| BR-8 | Expected revenue = value × probability ÷ 100 | 1, 2 | `test_pipeline_move.py`, `test_dashboard.py` *(added)* |
| BR-9 | Overdue and coming-up follow-ups | 1 | `test_followups.py`, `dashboard.spec.ts` |
| BR-10 | What a delete keeps, unlinks or deletes | 1 | `test_deletes.py`, `organizations.spec.ts` |
| BR-11 | Local time zone for today and months | 1 | `test_config.py` *(added)*, `test_dashboard.py` |
| FR-1 | Icon sidebar with names, tooltips and the current section | 3 | `smoke.spec.ts` *(names and tooltips added)* |
| FR-2 | Opens on the dashboard; a URL for each screen | 3 | `smoke.spec.ts` *(added)* |
| FR-3 | Page not found | 3 | `smoke.spec.ts` *(added)* |
| FR-4 | A unique page title for each screen | 3 | `smoke.spec.ts` *(added)* |
| FR-5 | Keyboard shortcuts that can be turned off | 3 (provider), 7 (dashboard actions) | `Shortcuts.test.tsx` |
| FR-10 | Case-insensitive search across the columns shown | 2, 4 | `test_listing.py`, table e2e tests |
| FR-11 | No results found, and an empty search shows every row | 4 | `DataTable.test.tsx` |
| FR-12 | Sort by heading, `aria-sort` | 2, 4 | `test_listing.py`, `DataTable.test.tsx` |
| FR-13 | Add, edit, delete, and the name opens the record | 4 | table e2e tests |
| FR-14 | 25 rows a page, paging, and a count | 2, 4 | `test_listing.py`, `organizations.spec.ts` *(added)* |
| FR-15 | Columns for each table | 4 | `deals.spec.ts` *(added)* |
| FR-16 | Status filter with counts | 2, 4 | `test_listing.py`, `contacts.spec.ts` |
| FR-20 | Dialog: Esc closes it and focus goes back | 3 (Dialog), 4 | `deals.spec.ts` *(added)*, `a11y.spec.ts` |
| FR-21 | Required marks, errors at the field, focus on the first error | 4 | `deals.spec.ts`, `schema.test.ts` |
| FR-22 | Message after a save | 3 (Toast), 4 | `deals.spec.ts` *(added)* |
| FR-23 | Searchable pickers, None, the organization's contacts first | 4 | `deals.spec.ts` *(added)* |
| FR-24 | Stage fills in the probability in the form | 4 | `deals.spec.ts` *(added)* |
| FR-25 | Delete confirmation with impact counts | 2 (counts), 4 | `test_deletes.py`, `organizations.spec.ts` |
| FR-30 | Organization page | 5 | `organizations.spec.ts` |
| FR-31 | Contact page | 5 | `contacts.spec.ts`, `timeline.spec.ts` |
| FR-32 | Deal page: stepper, figures, red date when late | 5 | `timeline.spec.ts`, `deals.spec.ts` |
| FR-33 | Edit and delete on pages; deleting goes back to the table | 5 | `organizations.spec.ts` *(added)* |
| FR-40 | Composer for logging activities | 5 | `timeline.spec.ts` |
| FR-41 | Timeline, newest first, with follow-up status | 2 (API), 5 | `test_timeline.py`, `timeline.spec.ts` |
| FR-42 | Edit and delete activities; mark follow-ups done | 5, 7 | `test_activities.py`, `timeline.spec.ts`, `dashboard.spec.ts` |
| FR-50 | Six columns with counts, value and expected revenue | 6 | `pipeline.spec.ts` |
| FR-51 | Open totals in the header | 6 | `test_pipeline_move.py`, `pipeline.spec.ts` |
| FR-52 | Card contents; late card stands out *(follow mockup C; update the wording in Phase 6)* | 6 | `pipeline.spec.ts` |
| FR-53 | Drag to any place; order kept | 1 (positions), 6 | `test_pipeline_move.py`, `pipeline.spec.ts` |
| FR-54 | Shown before it's saved, rolled back if the save fails | 6 | `board.test.ts`, `pipeline.spec.ts` |
| FR-55 | Keyboard moves, announcements, Move to menu | 6 | `pipeline.spec.ts`, `a11y.spec.ts` |
| FR-56 | Add deal in a column, at the top | 6 | `test_pipeline_move.py`, `pipeline.spec.ts` *(top added)* |
| FR-57 | Columns scroll by themselves | 6 | `pipeline.spec.ts` *(added)* |
| FR-60 | Six key figures | 2 (API), 7 | `test_dashboard.py`, `dashboard.spec.ts` |
| FR-61 | Revenue line, 6 months, current month marked | 2, 7 | `test_dashboard.py`, `dashboard.spec.ts` |
| FR-62 | Deals-won bars | 2, 7 | `test_dashboard.py`, `dashboard.spec.ts` |
| FR-63 | Funnel | 2, 7 | `test_dashboard.py`, `dashboard.spec.ts` |
| FR-64 | Follow-ups table | 2, 7 | `test_followups.py`, `dashboard.spec.ts` |
| FR-65 | Recent activity, 10 newest, View all | 2, 7 | `test_dashboard.py`, `dashboard.spec.ts` *(View all added)* |
| FR-66 | Tooltips on hover and focus; text alternatives | 7 | `dashboard.spec.ts` *(focus added)*, `a11y.spec.ts` |
| FR-67 | Figures recalculated on each load | 2, 7 | `dashboard.spec.ts` |
| FR-70 | `npm run dev` starts both servers | 0 | Manual check *(added)* |
| FR-71 | A new database is seeded | 1 | `tests/test_db.py` |
| FR-72 | `npm run seed` with confirmation | 0 (script), 1 | `test_seed.py`, `persistence.spec.ts` *(no answer added)* |
| FR-73 | Every change is saved | 1, 2 | `test_db.py` *(added)*, `persistence.spec.ts` |
| NFR-1 | Chrome at 1280px and up | 3, 8 | `smoke.spec.ts` *(1280 added)* |
| NFR-2 | Under 1 second with the large data | 8 | `performance.spec.ts` |
| NFR-3 | WCAG 2.2 AA, keyboard, focus, contrast | 3–8 | `a11y.spec.ts` |
| NFR-4 | Offline, with bundled fonts | 3 | `offline.spec.ts` |
| NFR-5 | No console errors or warnings | 8 (and every phase) | `console.spec.ts`, the console check in `fixtures.ts` |
| NFR-6 | One command on Mac, Linux and Windows | 0 | Manual check *(added)* |
| NFR-7 | Tests never touch the user's data | 0 | `test_test_guard.py` *(added)* |
| NFR-8 | One `h1` and headings in order | 3 | `a11y.spec.ts` |
| NFR-9 | Inline SVG icons, hidden or named | 3 | `a11y.spec.ts` *(added)* |

**How to keep this complete:** when the spec changes, search it for every `BR-`, `FR-` and `NFR-` ID again and compare the list with this table. During the build, each test should name the IDs it covers in its title, for example `test("FR-24 stage fills in probability")`, so a search of the tests shows which IDs have a test.
