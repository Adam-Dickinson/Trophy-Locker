# CLAUDE.md

Guidance for Claude Code in this repo.

## What this is

**Trophy Locker** (formerly Achievement Tracker; the GitHub repo is now `Trophy-Locker`, the local repo folder keeps the old name): Electron desktop app (TypeScript everywhere, React UI) tracking achievements/trophies across Steam, Xbox, PlayStation, Epic, Ubisoft, EA, plus shadPS4 and RPCS3 emulators (ADR-0015; more emulators after v1). Runs in tray, shows animated unlock toasts. **Read before non-trivial changes:**

- [docs/SPEC.md](docs/SPEC.md): requirements, DB schema, provider interface, IPC contract
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): code areas, data flow, folder structure
- [docs/PROVIDERS.md](docs/PROVIDERS.md): per-platform notes (endpoints there **unverified**)
- [docs/PROJECT-MAP.md](docs/PROJECT-MAP.md): every folder/file, how they connect, where to work per change
- [docs/adr/](docs/adr/): decisions made. 0003 stack; 0004 zod for provider replies; 0005 library scope, baseline cutoff, tiered polling; 0006 v1 provider scope/order; 0007 refreshing credentials; 0008 Epic/Ubisoft/EA before PlayStation; 0009 Ubisoft sign-in window; 0010 EA sign-in window; 0011 Steam family library; 0012 PlayStation sign-in + `npsso`; 0013 SteamGridDB artwork with user's key; 0014 virtualized lists, Library filtered in UI; 0015 shadPS4 + RPCS3 in v1; 0016 release and updates; 0017 launching installed games; 0018 stream overlay for OBS; 0019 exclusive full-screen detection with koffi; 0020 overlay kept in full-screen, Windows notification opt-in; 0021 in-app feedback through Web3Forms; 0022 achievement sets, completion by the base game. Don't relitigate without new ADR.

Owner is **new to React**: write clear, idiomatic UI code; explain non-obvious React concepts in replies.

## Repo layout

- `src/shared` types/contracts used by both sides (domain, provider interface, `ipc.ts`)
- `src/main` Node main process: `store/` (SQLite), `providers/`, `sync/`, windows, tray, overlay service, IPC handlers
- `src/preload` builds `window.api` (only bridge to UI)
- `src/renderer/src` React UI (`app/`, `features/*`, `components/`, `overlay/`, `styles/`)

Dependency rule: `shared` ← `main/store`, `main/providers` ← `main/sync` ← `main`. Renderer imports only `shared`, never `main`. Providers never touch DB; UI never calls providers.

## Commands

```bash
npm install              # also downloads Electron's binary (postinstall)
npm run dev              # run the app with hot reload
npm test                 # Vitest (Node tests + jsdom component tests)
npm run lint             # zero warnings allowed
npm run typecheck        # main/preload/shared and renderer configs
npm run format           # Prettier on src and config files (CI runs format:check)
npm run build            # typecheck + production build into ./out; run it with `npm start`
npm run dist:dir         # package the unpacked app into ./release/win-unpacked (electron-builder)
npm run dist             # build the NSIS installer into ./release
```

Electron binary missing (`Error: Electron uninstall`): run `npx install-electron`.

**Shell with `ELECTRON_RUN_AS_NODE` set (VS Code extension host, so Claude Code's shell) makes Electron act as plain Node**: app fails with `Cannot read properties of undefined (reading 'requestSingleInstanceLock')`. Unset first (`env -u ELECTRON_RUN_AS_NODE ...` in bash, `Remove-Item Env:ELECTRON_RUN_AS_NODE` in PowerShell).

**Git Bash: never `cd /e/Repos/...` before running Vitest.** Every test file then fails with `Vitest failed to find the runner` and `no tests`. Use `cd "E:/Repos/Achievement-Tracker"` or PowerShell.

## Status

Scaffold real and verified (lint, typecheck, 2922 tests plus 4 opt-in large-library tests, production build, scripted run of built app, idle measurement of the packaged app). Built: sync engine (Scheduler, tiered polling, baseline cutoff, `safeStorage` secrets); providers Steam (near-real-time via stats file), Xbox, Epic, Ubisoft, EA, PlayStation, shadPS4, all connectable from Accounts screen; RPCS3 built and connectable (Accounts and onboarding), its earned-trophy state and time format unverified until a trophy is earned in RPCS3, other emulator providers stubs. Also: cross-platform game linking, platinum for every game (F-35), notification service + overlay toasts with live settings, stream overlay for OBS (ADR-0018: the same toasts as a localhost Browser Source page over Server-Sent Events, off by default; checked in OBS during a real stream), Afterglow UI (nav, Dashboard, Library, Game detail, Activity, Accounts, Settings, onboarding, empty states), SteamGridDB artwork (ADR-0013), redacted rolling logs with a Logs viewer and a Start with Windows switch in Settings, accessibility pass, NSIS installer (per user, unsigned) with a tag-triggered release workflow and notify-only updates (ADR-0016), launch module (`src/main/launch`, ADR-0017: Steam, Xbox and RPCS3 installs found and games started through the launcher, Windows app activation (Xbox) or the emulator, an Emulator program row on Accounts, Play on Game detail, Installed filter in the Library; Steam and RPCS3 launches checked by hand, Xbox launch not yet; shadPS4 launching deferred), RPCS3 cover art from `ICON0.PNG` via the `trophy-art://` protocol, version 1.0.0 measured against N-01..N-07 (`docs/PERFORMANCE.md`). Exclusive full-screen detection (ADR-0019: Windows' `SHQueryUserNotificationState` through koffi, checked when a toast is due) with an opt-in Windows notification (ADR-0020: off by default, because Windows hid its pop-ups in real games while the overlay showed), and quiet hours: backend and settings built, Settings card not yet. Replay of an earned unlock's pop-up from Game detail (F-28), on the desktop and the stream overlay. Achievement sets (ADR-0022: Steam sets and PlayStation trophy groups as sections on Game detail, a game completed once its base game is, DLC counted apart; live sync not yet checked). Choice of notification sound (F-47: four synthesized sounds, and the user's own file per unlock type, copied into `userData`; desktop only, the stream overlay keeps Classic). In-app feedback (ADR-0021): an "Enjoying Trophy Locker?" popup a week after the first run and a Send feedback button in Settings, sent to the owner's email through Web3Forms via `net.fetch`. Sync failures are explained on cards and Accounts, and a "What's new" pop-up shows release notes after an update (`src/shared/release-notes.ts`: add an entry for every release, a test enforces it). Per-feature detail: `docs/PROJECT-MAP.md`, `docs/ROADMAP.md`. Design targets: Superdesign canvas (link in `docs/design/README.md`), snapshots in `docs/design/mockups/`; tokens in `src/renderer/src/styles/index.css`.

## Rules

1. **Providers are pure adapters.** Return normalized `Remote*` objects. No SQL, notifications, or UI knowledge.
2. **Baseline rule:** a game's first sync never announces unlocks from before its cutoff, so connecting an account never floods toasts (SPEC F-16, ADR-0005). Preserve in any sync change.
3. **Secrets only via `SecretStore`.** Never in SQLite, config, logs, renderer. Keep tokens wrapped in `Secret` (self-redacting).
4. **Never inject into or read memory of game processes.** Non-negotiable (anti-cheat safety). Overlay only changes its own window.
5. **Unofficial APIs are opt-in and labelled.** No provider that requires storing a user's password.
6. **Parsers defensive:** check JSON replies with zod (ADR-0004); local files also enforce size limits; throw `ProviderError('parse', ...)` on malformed input; fixture tests.
7. **Fixtures sanitized.** No real account IDs, tokens, emails in `tests/fixtures/`. Raw recordings go in `tests/fixtures/_raw/` (gitignored).
8. **SQL only in `src/main/store`.** Schema change = new `migrations/NNNN_name.sql`, never edit an applied one; add upgrade test.
9. **Renderer is untrusted web content.** Keep `contextIsolation` and `sandbox` on, Node integration off. New capabilities go `shared/ipc.ts` → `main/ipc.ts` (validate sender and payload) → `preload/index.ts`.
10. **Verify endpoints and file formats before coding against them.** PROVIDERS.md is prior knowledge, not ground truth. Capture a real response/file, record findings.
11. **No `"type": "module"` in package.json:** main and preload build as CommonJS (sandboxed preload can't be ES modules).

## Style

- TypeScript strict (`noUncheckedIndexedAccess` on), no `any`; prefer `interface` for object shapes, string-literal unions over enums, `Record<Union, ...>` tables for exhaustiveness
- Prettier (no semicolons, single quotes); ESLint zero warnings; fix rather than disable rules
- React: function components + hooks; state as local as possible; effects clean up; components under `features/<area>/`; shared UI in `components/`
- Styling: Tailwind utilities with design tokens (`bg-surface-1`, `text-fg-muted`, `border-rarity-rare`...). **Never name a colour token `base`, `sm`, `lg`, `xl` etc.**: collides with Tailwind font-size utilities, silently breaks text colour. No hard-coded hex in components.
- Match surrounding code; keep functions small
- **No code comments** (owner's choice): explanations go in docs (mainly `docs/PROJECT-MAP.md`) and replies. Only tool directives stay: `/// <reference types=...>`, `// @vitest-environment jsdom`, unavoidable `eslint-disable` (reason in docs). Applied migration files keep theirs (rule 8)

## Project skills

`.claude/skills/` (git-ignored, machine-local; if missing follow same steps using docs): `add-provider`, `add-emulator-adapter`, `db-migration`, `write-adr`.

## Definition of done

`npm run lint`, `typecheck`, `test` pass; `npm run format:check` clean; docs updated if behaviour/spec changed; UI changes checked by running the app; provider work: fixtures added, PROVIDERS.md updated with what was actually verified.

## Tests are written by Claude

Owner does not write tests; Claude does. Before any commit or PR:

1. Cover the change. Add/update tests beside code (`*.test.ts` / `*.test.tsx`) for new behaviour, changed behaviour, every bug fixed. Test what code does, not styling: content, accessibility text, props/states, data mapping, edge cases. Pure styling (token, class name) needs no test; say so.
2. Run `npm run format:check`, `lint`, `typecheck`, `test`, then commit, then open PR.
3. State tests added/changed in commit message and PR description.

Tests describe intended behaviour. If one fails because owner's code is wrong or unfinished, report it, leave production code to owner; never weaken a test. If owner says already committed, add tests in follow-up commit before PR.

## When the owner says they've committed

Sync docs with the commit. Read change (`git show`, or `git diff <base>..HEAD`), update what it made stale:

- `docs/ROADMAP.md` (tick/add items), `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, `docs/PROVIDERS.md` (only actually verified), `docs/PROJECT-MAP.md` (file map: new/moved/removed files, status labels), `README.md`. New ADR only for architectural decisions.
- **Status** section and counts in this file (tests, providers).
- Code comments the change made wrong.
- Docs and comments only, never behaviour. Leave edits uncommitted; list what changed and any doubts.

## Solving complex problems

Work in this order. Each step names where to look in this codebase.

1. **Find the layer before reading code.** Symptom to starting point:
   - Toast missing, doubled, or a flood after connecting: `sync/sync-pass.ts` (baseline cutoff), then `notifications.ts` (pause, quiet hours, rarity and platform filters, dedupe key), then `fullscreen.ts` (delivery choice), then `overlay-service.ts`.
   - Account stuck on "syncing" or never syncing: `Scheduler.#runLoop` in `sync/scheduler.ts`, and that account's `sync_state` rows (`last_error`, `next_due_at`).
   - Wrong counts, or a game shown twice: the `ENTRIES` aggregate and `rank` in `store/library-store.ts`, then `store/game-links.ts`.
   - Screen not refreshing: `IPC.dataChanged` (coalesced to 1 s in `main/index.ts`), then the `version` bump in the screen's `use*` hook.
   - Sign-in fails: the window's rule in `navigation.ts`, the cookie domain, then the provider's `auth.ts`.
2. **Reproduce in a failing test at the narrowest seam before changing code.** Parser: a fixture. Store: an in-memory database with the real migrations. `Scheduler`: a fake provider, injected `now` and `random`, fake timers. Component: `src/renderer/src/test/fake-api.ts`. If none of these can reproduce it, the fault is in the wiring (`main/index.ts`), which has no tests: run the built app.
3. **Unknown endpoint or file format (rule 10).** Capture a real reply into `tests/fixtures/_raw/`, sanitize it into a fixture, write the zod schema from the capture, then record what was verified in PROVIDERS.md. Never write a parser from memory of an API.
4. **Scheduler changes keep these invariants.** One round per account at a time (`#inRound`). After every `await`, check `signal.aborted` before writing. Never `await` between `BEGIN` and `COMMIT`: all accounts share one `DatabaseSync` connection, so another account's loop would write into the open transaction. Every failure path writes `sync_state` and returns a next due time or `'stop'`. The baseline rule (rule 2) holds on a game's first sync.
5. **Slow screen or slow start.** `node:sqlite` is synchronous on the main thread, so a slow query freezes the tray, the toasts and every IPC call. Measure first (`TL_LARGE=1`, method in `docs/PERFORMANCE.md`). Then, in this order: fix the query or add an index; refetch less often (narrower change events); cache; only then a worker thread, which needs an ADR.
6. **A feature that crosses processes.** Build in dependency order and let the type checker point at the next step: `shared/ipc.ts` (channel, types, `TrophyLockerApi`), `main/ipc.ts` (sender check, zod schema, `IpcHandlers`), the wiring in `main/index.ts`, `preload/index.ts`, `fake-api.ts`, the hook, the component.
7. **Schema change.** Use the `db-migration` skill, and also update `store/export-store.ts` and the large-library test when the read paths change.
8. **Two workable designs with different trade-offs.** Write the ADR (`write-adr` skill) before the code, not after.

## Audit: open findings (14 November 2026)

Whole-repo audit at version 1.4.2. At the audit, format, lint, typecheck and build were clean and 2661 tests passed (4 skipped). These are findings, not decisions: fix one when working in its area and delete its line when done. Anything architectural still needs an ADR.

**Reliability**

- **Startup failure is silent.** `void start()` in `main/index.ts` has no catch, and `logging/capture.ts` only hooks `uncaughtExceptionMonitor`, not `unhandledRejection`. A corrupt database, a failed migration or an unreadable `secrets.json` can leave a process with no tray and no message. Fix: `start().catch(...)` that logs, shows `dialog.showErrorBox` (as `dataFolderReady` already does) and exits; also log `unhandledRejection`.
- **Quit drops work.** `before-quit` runs `void logger.flush()`, so the last log lines can be lost, and the database is never closed. Fix: hold the quit until the flush resolves, then `db.close()`.
- **No backup before a migration.** `store/migrate.ts` rolls back a migration that throws, but a migration that runs and is wrong still destroys data. Fix: `VACUUM INTO` a dated copy whenever a migration is pending; keep the last two.
- `Scheduler.stopAccount` leaves the account's `#attempts` and `#urgent` entries behind.

**Performance**

- **Refetch storm during a sync.** `Scheduler.#syncGame` calls `onDataChanged` after every game, changed or not; `onSyncingChanged` sends the same event; every data hook refetches on it. Library also mounts `useDashboardStats`, so a large library pays `listLibraryGames` plus `getDashboardStats` (76 ms and 267 ms at 5,000 games) on the main thread up to once a second. Fix: have `runSyncPass` report whether rows changed, send "syncing changed" as its own cheap event, and give `dataChanged` a scope.
- **Cold start is not measured with data.** `relinkGames` and `awardPlatinums` run for every game before the tray exists (several queries per game; `awardPlatinums` outside a transaction). N-06 (2.87 s against 3 s) was measured at 1.0.0 on an empty database. Fix: re-measure with a seeded library; run both after the tray is up, or only after a version or schema change.
- **Indexes.** `idx_pgame_game` (0001) and `platform_game_game_id` (0003) are the same index. `idx_unlock_detected` serves no query, while Activity and the Dashboard sort on `unlock.unlocked_at` with no index. One new migration fixes all three.
- Per-game queries in a round: `syncDueGames` calls `getSyncState` once per game, `#isListed` loads every external id to test one, and `store/` prepares each statement again on every call. Low priority.

**Structure**

- **`main/index.ts`.** `start()` is about 520 lines. `mainWindow && !mainWindow.isDestroyed()` appears 13 times, the open or save dialog pattern 3 times, `fileExists` twice, the RPCS3 folder listing twice. Extract `sendToMain(channel, payload)`, one dialog helper, and one function per area (notifications, sign-in, launch, updates).
- **`main/ipc.ts`.** 65 handlers repeat the sender check by hand. A `handle(channel, schema, fn)` wrapper makes the check impossible to forget and removes a few hundred lines. Invalid input is handled three ways (typed failure, silent default, silent ignore): choose one per kind and log the silent ones.
- **Provider HTTP.** `xboxFetch`, `ubisoftFetch` and the EA, Epic, PlayStation and Steam equivalents are the same function (network error, 429, 5xx, JSON). Move it to `providers/http.ts` (which already has `withTimeout`) with a cap on reply size (rule 6 caps local files only).
- **Transactions.** `inTransaction` exists but is private to `store/game-links.ts`; `BEGIN` and `COMMIT` are written by hand in `sync-store.ts` and `migrate.ts`, and in `sync/scheduler.ts` and `sync/sync-pass.ts`, which breaks rule 8. Export the helper and move the two sync transactions into store functions.
- `main/accounts.ts` has six `connect*` functions with six near-identical `*AccountsDeps` interfaces.

**Renderer** (the owner writes this code: explain the change, don't only patch it)

- **No error boundary.** An error while rendering blanks the window. Add one around `<main>` in `app/App.tsx` with a reload button.
- **Data hooks ignore a rejected read.** `useLibrary`, `useDashboardStats`, `useGame`, `useAccounts` and `useActivity` leave "Loading..." up forever if the call fails; only `useInstalled` handles it. All six are one pattern: write one `useApiQuery(fetch, deps)` that returns `{ data, error, reload }`.

**Tooling and tests**

- **ESLint is not type-aware** (`tseslint.configs.recommended`), so `no-floating-promises`, `no-misused-promises` and `switch-exhaustiveness-check` are off in a codebase built on `void promise` and union switches. Move to `recommendedTypeChecked`. Add `eslint-plugin-jsx-a11y` to hold the accessibility pass in place.
- **No coverage figures** (`vitest --coverage` is not set up), and the wiring in `main/index.ts` has no test. Add a smoke test that starts the built app with a temporary `--user-data-dir` and waits for `Ready in the tray` (as `scripts/measure-idle.ps1` does), and run it in CI.
- **CI has no dependency checks.** `npm audit` on 14 November 2026 reported 22 advisories (5 high: electron, vite, zod, undici, source-map-js), most with a fix that is not a breaking change. Add Dependabot (npm and actions) and `npm audit --omit=dev` to CI.
- `tests/fixtures/steamgriddb/grids-death-stranding.json` holds a real SteamGridDB uploader name and SteamID64 in a notes field (rule 7).
- Comments left in code against the style rule: `src/main/windows.ts` (2), `src/shared/errors.ts` (4), and one cut-off line in `vitest.config.ts`.

## graphify

Knowledge graph at graphify-out/ (god nodes, communities, cross-file relationships).

- Codebase questions: first `graphify query "<question>"` when graphify-out/graph.json exists. `graphify path "<A>" "<B>"` for relationships, `graphify explain "<concept>"` for one concept. Scoped subgraph, much smaller than GRAPH_REPORT.md or grep.
- If graphify-out/wiki/index.md exists, use it for broad navigation.
- Read GRAPH_REPORT.md only for broad architecture review or when query/path/explain miss.
- After modifying code, run `graphify update .` (AST-only, no API cost).
