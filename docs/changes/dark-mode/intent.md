# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- The toggle sits at the bottom of the sidebar, next to "Keyboard shortcuts". Page headers do not change.
- The choice is kept in the browser's own storage (`localStorage`), with no backend change, and is applied before the first paint so there is no flash of light mode. "Reset data" (FR-73) leaves it alone, because it is a display preference and not data.
- Dark surfaces follow the brand skill: page `#04232E` and black panels (this replaces the earlier "deeper Midnight" idea, because brand guidelines take priority). The Sea Green, Raspberry and Marigold accents stay. Stage colors and status chips are adjusted where needed so they still meet 3:1 (parts) and 4.5:1 (text), and a stage is still never shown by color alone.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Spec follow-up

When the change is finished, `docs/spec.md` is updated: remove dark mode from "Accountable doesn't have", and add the toggle, the stored preference and the dark tokens.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
