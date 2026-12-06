# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today and is the source of truth for what Accountable does.

- `docs/spec.md`: the product: its problem, requirements, rules and design
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding standards. Follow them in every change
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: how changes are reviewed

## Changes

Each change has its own folder, `docs/changes/<branch name>/`, named after the git branch it is built on. The folder holds:

- `intent.md`: what the change is for and what it should achieve
- `plan.md`: how the change will be built and proved

Read only the current change's folder: the one named after the branch you are on (`git branch --show-current`). The other folders are past changes. Don't read them, because what they describe is already in `docs/spec.md`.

When a change is finished, update `docs/spec.md` so it describes the product with the change in it.

Update `docs/STATUS.md` when you finish a piece of work

## Deploy

At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md`.

## Testing

`npm test` is the one command that proves the app works. Run it before calling any piece of work done.

It runs, in order, and stops with a non-zero exit code at the first step that fails:

1. `npm run gen:api`: regenerates `frontend/src/lib/api-types.ts` from the backend
2. TypeScript type check of the frontend
3. Vitest: frontend unit tests (`frontend/src/**/*.test.ts(x)`)
4. pytest: backend unit and API tests (`backend/tests/`)
5. Playwright: end-to-end tests in the installed Google Chrome (`e2e/*.spec.ts`)

The end-to-end tests start their own backend and frontend on ports 8765 and 5199 with a temporary database,
so nothing else needs to be running and your data in `data/accountable.db` is never touched.
To run one part only: `npm test -- vitest`, `npm test -- pytest` or `npm test -- playwright`.
Don't mark work as done while `npm test` fails.

## Checks

`npm run check` is the full quality gate. Run it before calling any piece of work done, and don't mark work as done while it fails.
It runs, in order, and stops at the first step that fails:

1. Prettier and ESLint for the frontend (recommended TypeScript, React Hooks and accessibility rules)
2. `ruff format` and `ruff check` for the backend
3. ty for the backend (tsc for the frontend runs inside `npm test`)
4. gitleaks across the repo (the git-ignored `.env` is allowed)
5. `npm test`, with Vitest and pytest each failing below 80% unit test coverage

Cyclomatic complexity is capped at 15 per function (ESLint `complexity`, ruff `C901`).
`npm run check:quick` runs the same checks without the end-to-end tests. `npm run format` fixes the formatting.
Fix what the checks find; never weaken a rule. If a rule doesn't suit the project, ask first.

### Hooks

- Git pre-commit (`lefthook.yml`, installed by `npm install`): formats the staged files, then runs lint, types and gitleaks. It skips the tests.
- When you finish a turn, `.claude/hooks/check-on-stop.mjs` runs `npm run check:quick` and sends a failure back to you to fix. It blocks once, then lets you stop.
- `.claude/hooks/block-env-edits.mjs` blocks any edit to the secrets file. Never try to work around it.
