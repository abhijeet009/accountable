# Status

The MVP in `docs/changes/mvp/plan.md` is built: Phases 0 to 7 are done, and Phase 8 (performance, accessibility and finish) is in progress.

## Run, test and reseed

- `npm run dev` starts the backend and the frontend and prints the URL to open.
- `npm test` regenerates the API types, then runs the type check, Vitest, pytest and Playwright (see `AGENTS.md`).
- `npm run seed` replaces the data with the sample data (asks first; `--yes` skips the question, `--large` loads the performance data).

## Done

- `docs/spec.md`, the MVP change in `docs/changes/mvp/`, and the design: mockup C, Command, is the chosen design (`docs/mockups/`, `docs/design/`).
- Backend (`backend/`): tables, business rules BR-1 to BR-11, the sample and large seeds, and every endpoint in spec section 2.5.
- Frontend (`frontend/`): the shell, sidebar and shortcuts, the three tables, add/edit/delete dialogs, record pages with timelines, the pipeline board, and the dashboard.
- Tests: pytest, Vitest, and the Playwright specs in `docs/changes/mvp/plan.md` section 4, including `dashboard`, `console`, `performance`, `a11y`, `offline` and `visual`.
- Review fixes (`docs/REVIEW.md` pass): recent activity paging no longer skips items that share a time; the pipeline keyboard move drops only the picked-up card; overlapping pipeline moves each report a failed save; the "Move to…" menu can be reached by Tab when shortcuts are off; `N` opens the new deal form on every screen; three axe violations fixed (global search, funnel link, record picker).
- Quality gate: `npm run check` (and `check:quick` without the end-to-end tests, `npm run format` to fix formatting) runs Prettier, ESLint (TypeScript, React Hooks, accessibility), ruff, ty, gitleaks, a complexity cap of 15 and 80% unit test coverage. Frontend coverage is about 95-100% and backend 97%.
- Hooks: a lefthook pre-commit (format staged files, then lint, types and gitleaks; no tests), and two Claude Code hooks in `.claude/settings.json`: a Stop hook that runs `check:quick` and blocks once on a failure, and a PreToolUse hook that blocks edits to the secrets file.

## Open

- `e2e/contacts.spec.ts` (FR-13) failed once in a full `npm run check` run and passed 5 of 5 times alone, so it looks timing-sensitive under load. Not yet investigated.
- **NFR-2:** with the large seed, `/pipeline` loads in about 1.03–1.05 s against the dev server, just over the 1-second limit, so `performance.spec.ts` fails. The backend builds the board in under 5 ms. The time goes into rendering about 1,000 cards.
- Manual checks in `docs/spec.md` section 2.6: `npm run dev` on Linux or Windows, an end-to-end run in Chrome by a person, the design comparison using the `visual.spec.ts` screenshots, and QA sign-off.
- Minor review findings not yet fixed (see the review): tables past their last page, forms that reset on a re-render, related lists capped at 200, and a few others.
