# Plan: dark mode

This plan delivers `docs/changes/dark-mode/intent.md`, as described in `docs/spec.md` (FR-7, section 2.1). Colors follow the `brand` skill. No new dependency is needed.

**Where the work stands.** The code in phases 1 to 4 was already written in commit `90f7606` before this plan was drafted, so the plan records it as it was built. Phase 5 is what is still open. Each phase says which it is.

The plan has four sections: **Files that change**, **Order of work**, **Risks** and **Proof**.

---

## 1. Files that change

Every file is changed unless it is marked *(new)*.

### Frontend (`frontend/`)
| File | Change |
| --- | --- |
| `src/styles/tokens.css` | Adds the tokens that components were hard-coding (field border, placeholder, row hover, key edge, switch, closed column, chart colors, inverse surface, focus gap, on-stage text, stage halo). Adds one `:root[data-theme='dark']` block with every dark value, and `color-scheme` for native controls |
| `src/styles/global.css` | Replaces every literal `#fff` and one-off color with a token. Stacks the two sidebar buttons. Gives `.btn-primary kbd` its own ink so the shortcut hint stays readable in both modes |
| `src/ui/Theme.tsx` *(new)* | `ThemeProvider` and `useTheme`. Reads and writes `localStorage` (`accountable.theme`), sets `data-theme` on `<html>`, and survives unavailable storage |
| `src/ui/Sidebar.tsx` | A "Dark mode" toggle button (`aria-pressed`, tooltip) above "Keyboard shortcuts" |
| `src/ui/Icon.tsx` | Adds the `moon` and `sun` icons (inline SVG, NFR-9) |
| `src/main.tsx` | Wraps the app in `ThemeProvider` |
| `index.html` | A tiny inline script that applies the saved mode before the first paint |
| `src/features/dashboard/charts.tsx` | Replaces hex constants with tokens (`var(--chart-line)` and so on). The funnel text color comes from the stage |
| `src/features/dashboard/DashboardPage.tsx` | The legend swatch uses the chart line token |
| `src/features/deals/stages.ts` | `STAGE_COLOR` holds tokens instead of hex values. Adds `STAGE_TEXT_COLOR` |
| `src/features/deals/pipeline/PipelinePage.tsx` | The header figures use the ink token instead of Midnight |
| `src/test-utils.tsx` | Renders tests inside `ThemeProvider` |
| `src/ui/Sidebar.test.tsx` | A unit test for the toggle |

### End-to-end tests (`e2e/`)
| File | Change |
| --- | --- |
| `dark-mode.spec.ts` *(new)* | The toggle and reload test, an axe pass over every screen in dark mode, and a dialog and error message check in dark mode |

### Docs
| File | Change |
| --- | --- |
| `docs/spec.md` | FR-7, the dark mode design section, NFR-3 in both modes, the "not in the product" list, the code layout and the traceability row |
| `docs/changes/dark-mode/intent.md` | Records the answers to the three questions and the switch to the brand's black panels |
| `docs/changes/dark-mode/*.png` *(new)* | Dashboard and pipeline screenshots in light and dark mode |

Not changed: the backend, the API, the database and `docs/design/styles.css`. The dark tokens live only in `tokens.css` (see Risks).

---

## 2. Order of work

### Phase 1: Move every color into tokens (light mode must not change) — done
1. List every literal color in `global.css`, `charts.tsx`, `stages.ts` and the inline styles.
2. Add a token for each, with the light value equal to today's value.
3. Replace the literals. Surfaces that were `#fff` use `--panel`. Dark small surfaces (tooltip, toast, chart tip, move menu, active segment, stepper) use `--inverse-bg` and `--inverse-ink`.
4. Move the stage colors and funnel text colors into tokens, and make `stages.ts` return `var(...)` strings.

*Exit:* the light screens look as before, and Vitest passes.

### Phase 2: Dark token set — done
1. Add `:root[data-theme='dark']` with the brand values: page `#04232E`, black panels, Sea Mist ink.
2. Lighten the accent text colors and add dark tints for chips.
3. Reverse the open-stage ramp so each stage reaches 3:1 on black, and pick the text color for each band.

*Exit:* every text and interface-part pair meets NFR-3 in dark mode.

### Phase 3: Theme state and the toggle — done
1. `Theme.tsx` with `ThemeProvider` and `useTheme`.
2. The inline script in `index.html`, so the saved mode is applied before the first paint.
3. The sidebar toggle, the icons and the provider in `main.tsx` and `test-utils.tsx`.

*Exit:* clicking the toggle changes the mode, and a reload keeps it with no flash.

### Phase 4: Proof and documents — done
1. The Vitest toggle test and `e2e/dark-mode.spec.ts`.
2. Take the four screenshots and review them by eye. This found the unreadable "N" hint on the New deal button, which was then fixed.
3. Update `docs/spec.md` and `intent.md`.

### Phase 5: Close-out — open
1. Retake the four screenshots, because they were taken before the hint fix.
2. Commit the second round of `docs/spec.md` edits.
3. Decide what to do about the `/pipeline` load-time test (see Risks). Success criterion 1 is not met until it passes.
4. Run `npm run check` once more and add the result to `docs/STATUS.md` if the project keeps one for changes.

---

## 3. Risks

| Risk | What could go wrong | How it is handled |
| --- | --- | --- |
| Light mode drifts | Moving colors into tokens changes a pixel somewhere | Each light token equals the old literal, and the light screenshots are compared with the earlier ones by eye |
| Flash of light mode | The saved dark choice only applies after React starts | The inline script in `index.html` sets `data-theme` first. The e2e test reloads in dark mode |
| Hard-coded colors left behind | A chart or inline style stays light in dark mode | A search for hex and `rgba` values in `src/`, plus the dark screenshots and the axe test |
| Contrast in dark mode | Text or parts fall under 4.5:1 or 3:1 | The axe test runs in dark mode on every screen. Stage colors were picked against black |
| Black panels on `#04232E` | The brand's black panels look flat, and the shadow barely shows | Followed the brand. If it looks flat, that is a brand decision to take, not a code fix |
| Reversed stage ramp | The spec's light ramp darkens with progress, and the dark ramp brightens | Recorded in the spec. Stage names are always shown, so color is never the only cue |
| Charts ignore tokens | Recharts takes SVG attributes, and `var()` may not resolve | Checked in Chrome, the only supported browser (NFR-1). The dark screenshots show the charts following the mode |
| No dark design source | `docs/design/styles.css` has no dark tokens, so it can disagree with `tokens.css` | The spec says where the dark tokens live. Adding them to the design file is a follow-up |
| Storage unavailable | `localStorage` throws in a locked-down browser | The read and write are in `try`/`catch`, and the mode still changes for the visit |
| Pre-existing slow test | `e2e/performance.spec.ts` fails on `/pipeline` at about 1030 ms against a 1000 ms limit, with and without this change | Left alone, as agreed. It blocks success criterion 1 |
| Phones and device setting | Someone expects the mode to follow the device or fit a phone | Both are out of scope in the intent and listed in the spec |

---

## 4. Proof

### Unit tests (Vitest, `frontend/src/`)
| Test | Proves |
| --- | --- |
| `ui/Sidebar.test.tsx`: switches to dark mode and back, and keeps the choice | The button reports `aria-pressed`, sets `data-theme` on `<html>`, and writes and updates `accountable.theme` |
| `ui/Sidebar.test.tsx`: the existing tests | The sidebar links, tooltips and shortcuts still work with the new button |
| The rest of the suite (303 tests) | Tokens in `stages.ts`, the charts and the pages did not break any behavior. It runs inside `ThemeProvider` through `test-utils.tsx` |

### End-to-end tests (Playwright, `e2e/dark-mode.spec.ts`)
| Test | Proves |
| --- | --- |
| The dark mode toggle works and is remembered after a reload | Success criterion 2. The toggle switches the mode, a reload and another page keep it, and switching back also survives a reload |
| Dark mode has no axe violations, contrast included, on any screen | The contrast rules from NFR-3 hold on the dashboard, the three lists, the three record pages and the pipeline |
| Dark mode dialogs and messages follow the mode | A dialog is the panel color and its error messages pass axe |

The existing `e2e/a11y.spec.ts` keeps proving light mode.

### Checks
- `npm run check` passes (success criterion 1). Open until the pipeline load-time test is dealt with.
- The four screenshots are saved in `docs/changes/dark-mode/` (success criterion 3), retaken after the hint fix.
