<!-- SPDX-FileCopyrightText: Camden Boren -->
<!-- SPDX-License-Identifier: GPL-3.0-or-later -->

# chisel frontend

React + TypeScript + Vite + Tailwind/shadcn single-page PWA. The production build lands in `front/dist`, which is embedded into the Go binary by `back/`.

## Structure

- `src/index.tsx` — React entrypoint, initial dark theme class, and service-worker registration (skipped under Cypress)
- `src/view/` — page-level views:
  - `app.tsx` — authenticated shell, navigation, state ownership, caching/sync, builder routing, summary/toast
  - `auth.tsx` — login/register forms
  - `workout.tsx` — active workout logging, feedback modes, progression prompts, exercise menus, notes/rename/relabel, progression preview
  - `builder.tsx` — mesocycle/template planner with drag-and-drop exercise ordering, per-exercise sets/increment/10RM/technique fields, and save/create dialogs
  - `plan.tsx`, `templates.tsx`, `mesocycles.tsx`, `custom-exercises.tsx`, `settings.tsx`
- `src/comp/` — shared dialogs/components: exercise picker/detail (sanitized YouTube/direct-video embeds), feedback dialog, summary dialog, template detail, logo
- `src/comp/ui/` — shadcn-style primitives (button, dialog, dropdown, tabs, select, number input, etc.)
- `src/util/` — API client, shared types/constants, template-to-draft conversion, utilities, and the offline progression mirror
- `src/sw.ts` — service worker source, transformed to `dist/sw.js` by the Vite build plugin
- `public/` — PWA manifest, icons, and logo
- `cypress/` — e2e specs (`e2e/app.cy.ts`) and custom commands (`support/commands.ts`)

## State, auth, and offline flow

`view/app.tsx` owns the authenticated user, built-in catalog (`library`, `templates`), and user `State` (`customExercises`, `templates`, `mesocycles`, `settings`). `util/api.ts` sends bearer-authenticated JSON requests with `cache: "no-store"` and stores the token under `chisel-token`.

- **Online bootstrap**: `GET /api/app/bootstrap` populates user/state/catalog, normalizes state, applies theme, and persists caches.
- **Offline fallback**: if bootstrap fails without a 401 and a cached token/state exists, the app loads `chisel-cache` (user + state) and `chisel-catalog` (library + templates) from `localStorage`, marks itself offline, and shows a toast. Cache reads are wrapped so private-mode/storage failures degrade gracefully.
- **Local-first mutations**: `commitState` normalizes the next state, updates React state and `stateRef`, schedules a debounced `chisel-cache` write (250 ms, flushed on `pagehide`/`beforeunload`), and marks dirty.
- **Sync**: debounced saves call `PUT /api/app/state` after 600 ms; immediate mutations sync right away. Concurrent requests set a dirty flag and reschedule when the in-flight save finishes. `online`/`offline` events update status and trigger a flush when reconnected; 401 responses log out and clear caches.

`util/progression.ts` is a frontend mirror of the Go progression engine so offline actions match server behavior; shared golden vectors in `back/testdata/progression-vectors.json` are asserted by both Go tests and `front/test/progression.test.ts`, and `back/testdata/state-shape.json` locks the `State` wire shape against both Go structs and `types.ts`. It implements settings/state normalization, intensity inference, configurable intra-mesocycle weight ramps (including the per-exercise fixed-rep linear ramp), per-set rep drops and per-set cross-week autoregulation, weight/rep/RIR targets, target hydration (including per-set deload halving and `ignoreForProgression` local overrides), biofeedback set calculation, draft-to-mesocycle creation, and next-mesocycle generation using inter-mesocycle jumps and intensity-tier progression (Heavy load-only, Moderate double progression, Light Epley-based rep resets). `util/templates.ts` expands built-in/saved templates into draft days and fills per-exercise defaults from the catalog.

## Workout and planner behavior

- **Workout view**: shows automatic targets, intensity label/multiplier, RIR range (hidden on deload), per-set weight/reps/RIR inputs, and log buttons. Planned rep increases are gated by the configurable per-intensity week-over-week target-weight jump cutoff (default `5%` for all intensities). Feedback modes are full during training weeks, recovery-only (soreness/joint) on early deload workouts, and hidden on late deload workouts; first-week muscle hits skip soreness/joint until a later same-week hit. Manual weight/rep/set-count changes prompt to apply only to the current set/week or update future progressions, with optional weight/rep cross-adjustment when changing week-1 starting data. Menus support adding/removing sets, editing all exercise 10RMs in a dedicated dialog, intensity techniques, maintenance toggle, assisted-progression toggle (weight counts down instead of up, e.g. assisted pullups), duplicate/remove exercise, notes/rename/relabel, reset, summary, and ending a mesocycle.
- **Builder**: edits days/exercises with drag-and-drop reordering/moving; per-exercise sets, 10RM, weight increment, intensity technique (default `Straight`), maintenance, and a per-exercise “disable rep progression” option (off by default) that freezes that exercise's reps for the whole mesocycle and replaces the mesocycle's intra jump with the Settings `Linear (%)` linear load ramp (default `12.5%`) — the flag is deliberately per exercise, with no mesocycle-wide switch. Saves custom templates or creates a mesocycle with weeks, goal, units, and deload weight cut, snapshotting the goal’s intra/inter jump percentages, RIR ranges, maintenance muscles, and rep-progression cutoffs. The create/update dialog also offers optional custom RIR targets (per compound/isolation start→end) for that mesocycle only; unchecked on creation, the mesocycle snapshots the current settings, while edits keep its existing snapshot.
- **Other views**: plan/templates pick or edit templates with sex filtering; custom exercises manage user definitions (including validated video URLs, compound/isolation and assisted-machine flags); mesocycles list/open/rename/delete/generate next; settings manage display name, units, goal, intra/inter jump percentages, the per-intensity add-rep weight-jump cutoffs, mesocycle length, RIR ranges, deload cut, theme, and logout.

## PWA and styling

The service worker (`chisel-shell-v2`) precaches the app shell and caches same-origin `GET` responses, uses network-first navigation with cached `/index.html` fallback, cache-first assets, skips `/api/`, and only caches successful responses. The manifest provides standalone portrait PWA metadata and icons. Styling uses Tailwind v4 plus shadcn-style Radix primitives; Vite uses `@vitejs/plugin-react` and Oxc for `sw.ts`.

## Development and testing

```bash
npm install
npm run dev        # Vite dev server (proxies /api to 127.0.0.1:8090)
npm run build      # strict tsc + Vite production build (includes sw.js)
npm run lint       # oxlint
npm run test:unit  # tsc test config + Node golden/contract tests
npm run format     # oxfmt
npx tsc -p cypress/tsconfig.json --noEmit
```

Run e2e from the repo root with `./script/e2e` (builds the frontend/binary, starts a temp server, and runs Cypress) or `./script/build` for the full local check. `front/cypress.config.ts` selects Chromium/Chrome based on the platform and `CHISEL_CYPRESS_BROWSER`; CI runs it with Chrome. See the root README for Nix, Docker, and self-hosting details.
