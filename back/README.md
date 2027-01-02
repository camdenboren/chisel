<!-- SPDX-FileCopyrightText: Camden Boren -->
<!-- SPDX-License-Identifier: GPL-3.0-or-later -->

# chisel backend

Single Go binary built on PocketBase. It owns authentication, per-user state persistence, progression logic, and the embedded frontend.

## Structure

- `main.go` — PocketBase bootstrap, collection creation, security headers, static asset caching, and embedded `web/dist` serving
- `api.go` — auth/app HTTP handlers, state loading/saving, validation, revision checks, normalization, and rate limiting
- `models.go` — domain types, defaults, built-in exercise catalog (with video URLs), muscle groups, and built-in templates
- `progression.go` — set calculator, intensity inference, weekly weight/rep/RIR targets, target hydration, and next-mesocycle generation
- `progression_test.go`, `progression_vectors_test.go` — unit tests and shared Go/TS golden vectors (`testdata/progression-vectors.json`)
- `contract_test.go`, `api_test.go` — wire-shape contract fixture (`testdata/state-shape.json`) and state validation tests
- `web/dist/` — frontend build copied in before Go compilation (only `.gitkeep` is tracked)

## Startup and request flow

`main.go` creates the PocketBase app, ensures the `users` and `user_states` collections exist on bootstrap, registers `/api/app/*` routes, and mounts the embedded SPA as the fallback static route. When launched with no arguments it defaults to `serve --http=0.0.0.0:8090`; `configureDefaultOrigins` also adds a dummy `--origins chisel.invalid` when no `--origins` flag is supplied, keeping the default CORS policy same-origin only.

The static route serves `web/dist` with SPA fallback, gzip (1 KiB minimum), and cache headers:

- `/assets/*` — immutable one-year cache when the file exists
- `/sw.js`, `/`, `/index.html`, and extensionless SPA paths — `no-cache`
- other static files — one-day cache

All API responses set `Cache-Control: no-store`. Global security headers include CSP (allowing YouTube demo embeds only), `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, `X-Content-Type-Options: nosniff`, COOP/CORP, and HSTS when the request is TLS.

## Storage and isolation

PocketBase stores two app collections:

- `users` — auth collection with email/password and a `name` field (max 120 chars)
- `user_states` — one record per user: `owner` relation (unique index) plus a JSON `data` column (max 16 MiB)

Direct record CRUD rules are cleared on both collections. All app access goes through `/api/app/*`, where `withAuth` extracts a bearer token, resolves the auth record, and scopes every state read/write to that user. `loadState` creates a default state record on first access, decodes stored JSON, and normalizes the state; `saveState` marshals and persists it. `normalizeState` fills missing settings/arrays, clamps RIR ranges and mesocycle length, stamps the current `schemaVersion`, and rehydrates all mesocycle targets.

The app has a single write path: `PUT /api/app/state`. It validates the same custom-exercise and template rules as the rest of the API (`normalizeStateContent`: trimmed required names/muscles, defaults, and http(s)-only video URLs), then compares the client's `revision` with the stored revision. Stale writes return `409 Conflict` with the current server `state` instead of clobbering newer data; successful writes increment `revision`. `State` carries `schemaVersion` (currently `1`) and `revision`.

API requests share a 16 MiB body limit, gzip compression, and `no-store` responses. Register/login enforce 8–71 character passwords, normalize email, and rate-limit attempts per IP (30 per 15 minutes, returning `Retry-After: 900` when exceeded). Custom exercise writes trim name/muscle, require both, default rep/increment fields, and accept only empty or `http(s)` video URLs.

## API surface

- `GET /api/app/health` — unauthenticated health check
- `POST /api/app/auth/register`, `POST /api/app/auth/login` — return `{token, user}`
- `GET /api/app/me` — current user
- `GET /api/app/bootstrap` — user, state, built-in library/templates, muscle groups, server time
- `GET /api/app/library` — built-in library and muscle groups
- `GET /api/app/state`, `PUT /api/app/state` — full state read/replace
- No per-entity write routes; all mutations go through `PUT /api/app/state` after local-first edits

## Domain and progression model

Built-in exercises and templates are constructed once at startup and cached. Built-in compounds default to 6–9 reps and isolations to 12–15 reps (at most +1 rep per week over a 4-week training block), all with a 5 lb default increment; templates default to 5 weeks. Templates cover standard Upper/Lower 4-day, PPL 4-day and 6-day, Full Body 2-day, and sex-specific upper/lower emphasis 4-day splits; 4-day plans use Monday/Tuesday/Thursday/Friday.

### Settings and state

`State` contains custom exercises, saved templates, mesocycles, and settings. Settings include units, goal, per-goal intra-mesocycle ramp percentages and inter-mesocycle jump percentages, maintenance muscles, theme, display name, default mesocycle length (1–12 weeks, default 5), deload weight cut (`none`, `full`, `second-half`), per-intensity add-rep weight-jump cutoffs (default `5%` for all intensities), and separate compound/isolation RIR ranges. Defaults are intra `7.5/5/0%` and inter `5/2.5/0%` for bulk/cut/maintenance.

### Intensity and weights

Intensity is inferred from starting reps rather than chosen manually:

- **Heavy** — `<10` reps, base `0.95` (progresses to `1.00`)
- **Moderate** — `10–19` reps, base `0.65` (progresses to `0.70`)
- **Light** — `20+` reps, base `0.45` (progresses to `0.50`)

The final week of a multi-week mesocycle is a deload (`trainingWeeks = weeks - 1`). Weight targets are `base10RM × multiplier`, rounded to the exercise increment. The multiplier ramps across training weeks according to the mesocycle’s intra-mesocycle percentage (`intraJumpPercent / 100 / (trainingWeeks - 1)` per week, capped at `base + intraJumpPercent / 100`), so the configured weekly ramp is reached on the final training week. Maintenance exercises/muscles stay at the base multiplier.

**Fixed-rep exercises** carry a per-exercise `disableRepProgression` flag (set in the builder; there is no mesocycle-wide switch). Reps then stay at `repStart` for every training week and the load carries the progression: that exercise ramps on the Settings `linearRampPercent` (**`Linear (%)`, default `12.5%`**; unset or out-of-range values fall back to the default) in place of the mesocycle’s intra jump, both for the weekly increment and the one-step cap. The flag is snapshotted onto the mesocycle exercise at creation and carried into the next mesocycle.

**Assisted exercises** are an exercise-definition property (like `isCompound`), chosen when creating/editing an exercise or via the workout menu; the built-in assisted pullup/dip machines are pre-flagged. They mirror the algorithm: `base10RM` is the starting _assistance_ weight, week 1 starts at `base10RM`, and each training week sheds the same amount a normal lift would add (`base10RM − (multiplier − base) × base10RM`). The rep-increase cutoff compares against the relative weekly _reduction_ in assistance. A deload weight cut _doubles_ the assistance instead of halving it (less assistance is harder), and maintenance assisted exercises stay at `base10RM`.

### Reps and sets

`TargetReps` computes the first-set rep target by interpolating `repStart → repEnd` with `ceil` across training weeks. Exercises with `disableRepProgression`, maintenance, and single-week/single-rep-range exercises stay constant (the deload still halves them).

`HydrateTargets` builds every week/set:

- Week 1 uses planned targets; within each week, successive sets target fewer reps: Heavy `-1`, Moderate `-2`, Light `-3`, floored at 1.
- Planned rep increases only apply when the week-over-week target weight jump (after increment rounding) is at most the exercise intensity's cutoff in `addRepMaxJumpPercents` (default `5%` for all intensities). Larger jumps add weight only.
- Each set index autoregulates independently across training weeks: a week’s set target is the previous week’s effective reps for that same set plus the planned delta for that set, so a manual override on set 2 week 3 carries into set 2 week 4 without affecting set 1.
- Auto-managed reps (zero or equal to their old target) update to new targets; manual overrides are preserved. `ignoreForProgression` lets a manual override stay local to its set instead of carrying into later weeks.
- Deload week reuses week 1's set count, halves each week-1 set's effective reps independently (with per-set manual progression deltas preserved), uses week 1's target weight, and optionally halves the weight for the full week or the second half of days (assisted exercises double their assistance instead). Deload feedback is ignored by set recommendations and skipped by `latestFeedback`.

### RIR and biofeedback

`TargetRIR` interpolates the compound or isolation RIR range from start to end across training weeks. `0` RIR means the final rep was completed without failure; `-1` represents an actual failed rep. Maintenance and deload weeks use the range start. Each mesocycle snapshots its `compoundRir`/`isolationRir`, maintenance muscles, and rep-progression jump cutoffs at creation (with optional per-tier RIR overrides from the builder's custom RIR targets); later Settings edits only affect new mesocycles, and RIR overrides carry over to the next mesocycle.

`MapBiofeedback` converts feedback into `{pump, effort, soreness, joint}` (clamped 1–4). `CalculateSets` applies the 4-point feedback rules: one or two 4s remove sets (never below 1), no 4s with fewer than two 3s adds up to two sets when there are no 3s and fewer than two 2s.

### Next mesocycles

`NextMesocycle` clones the previous mesocycle, resets progress fields, and applies the previous mesocycle’s inter-mesocycle jump percentage. For non-maintenance exercises with a positive inter jump:

- Latest training-week feedback adjusts sets via `CalculateSets`; minimal pump+soreness (`<4`) guarantees at least `+1` set, clamped to 1–8.
- Progression depends only on intensity tier, not on whether an exercise is compound or isolation (that flag only affects default RIR ranges/defaults):
  - **Heavy** (`repStart < 10`, range below Light): increase `base10RM` by `max(2.5, pct × base10RM)`, rounded to increment; reps stay unchanged.
  - **Moderate** (`repStart 10–19`, range below Light): double progression—apply the percentage to `base10RM` and round to increment; if the weight increases, reps stay unchanged, and if rounding leaves the weight flat, add 1 rep instead.
  - **Light** (`repEnd >= 20`): if the weight increases and the range is crossing into Light (`repStart < 20`), re-estimate reps downward with Epley; once already Light, weight increases keep reps unchanged (e.g. 23 stays 23), while a rounded-away increase forces one weight increment and re-estimates reps downward instead of adding a rep.
- **Assisted** exercises mirror the tiers: Heavy reduces `base10RM` by `max(2.5, pct × base10RM)` (floored at one increment) with reps unchanged; Moderate/Light reduce `base10RM` by the percentage when the cut survives increment rounding, otherwise add 1 rep at the same assistance.

The new mesocycle is then hydrated with its intra-mesocycle ramp percentage, carried-over RIR ranges, and fresh snapshots of the current settings.

## Build and test

```bash
go test ./...
go vet ./...
go run . serve --http=127.0.0.1:8090 --dir=./pb_data
```

For a standalone binary, build `front/` and copy `front/dist` to `back/web/dist` before `go build` (or use `./script/build` / the Nix package, which embeds it automatically). The Nix package builds the frontend derivation and copies its `dist` into `web/dist` before building the Go module.
