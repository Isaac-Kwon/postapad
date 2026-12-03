# Postapad Agent Development Rules (`AGENTS.md`)

This document is the canonical rulebook for all coding agents and contributors working on **Postapad** (`https://postapad.isaack.dev`, `Isaac-Kwon/postapad`).

## 1. Permanent Identity Invariants (Never Change)
- **App display name**: `Postapad`
- **Permanent storage/package slug**: `postapad`
- **Production URL & `BASE_PATH`**: `https://postapad.isaack.dev` and `BASE_PATH=/`
- **Electron origin**: `app://postapad`
- **Origin-scoped resource prefixes** (defined in `packages/core/src/constants.ts`):
  - IndexedDB: `postapad-docs`, `postapad-app`
  - `localStorage`: `postapad:settings` (read-modify-write only, preserve unknown keys)
  - Cache Storage: `postapad-assets` (never call global `caches.match()` or delete caches outside the `postapad` prefix)
  - `BroadcastChannel`: `postapad:session-<sessionId>`
  - Web Locks: `postapad:doc-<idOrHash>`

## 2. Workspace Boundaries
- `packages/core`: Pure TypeScript with **zero** DOM, browser, or Electron dependencies. Shared across web, desktop, and future CLI/tools.
- `apps/web`: Preact + `@preact/signals` + Vite + CodeMirror 6 + lazy-loaded ProseMirror PWA. **Never** import `electron` directly; use a `platform` abstraction + preload bridge.
- `apps/electron`: Electron desktop shell hosting the exact same `apps/web` build over `app://postapad/`.

## 3. Private Data Protection (Hard Rule)
- `samples/` and especially `samples/private/` are strictly local and `.gitignore`d.
- **Never** open, read, copy, hash, snapshot, log, or emit derived data from `samples/private/` unless explicitly instructed by the user in that turn, and **never** commit or leave artifacts from it in git or CI.
- Automated tests and CI must exclusively use committed public files in `fixtures/`.

## 4. Language, Licensing & Documentation Conventions
- **Code comments & git commit messages**: English.
- **SPDX header**: Include `// SPDX-License-Identifier: MIT` (or `/* SPDX-License-Identifier: MIT */`) at the top of every source file.
- **Bilingual docs & release notes**: `README.md` + `README.ko.md`, `apps/web/release-notes.json` (`en` + `ko`), and GitHub issue templates are maintained in both English and Korean.
- **UI strings**: Always use `t("domain.key", "English fallback")` and keep `en.json` / `ko.json` in sync via `npm run i18n:extract` and `npm run i18n:check`.
- **Exported user files**: **NEVER** call `t()` in file formatters/serializers. Exported markdown and metadata formats must be byte-identical regardless of UI language.

## 5. Versioning & Release Notes Discipline
- Every commit with **user-visible changes** (features, bug fixes, UI changes) must bump the version of the affected workspace(s) **in the same commit**:
  - `0.x`: feature -> minor (`0.2.0`), fix/small improvement -> patch (`0.1.1`).
  - Docs/tests/CI-only commits do **not** bump versions.
- Web app version bump requires updating:
  1. `apps/web/package.json`
  2. `package-lock.json` (matching workspace entry)
  3. Top entry of `apps/web/release-notes.json` (`version`, `date`, user-facing `en` + `ko`).
- Electron shell (`apps/electron/package.json`) and core (`packages/core/package.json`) are versioned independently.
- Never reuse or downgrade a previously released version; re-check current `main` before committing.

## 6. Dependency Discipline
- Prefer small pure helpers over adding a new npm package.
- Whenever adding, updating, or removing a dependency, explicitly report: package name, old -> new version, target workspace, and reason, and synchronize `package-lock.json` with `npm install` so `npm ci` passes.

## 7. Security & Reliability Invariants
- **Strict CSP**: Every web E2E test asserts `securitypolicyviolation === 0` and unexpected console/page errors === 0.
- **Zero external requests by default**: Bundle all UI fonts, icons, and libraries. Any external network access (link metadata fetch, YouTube embeds, BYO-Key LLM, relays, About GitHub star) must be explicit opt-in.
- **No `innerHTML` with user/imported data**: Build DOM nodes via `document.createElement` + `textContent` or Preact VDOM.
- **No build timestamps or version strings in JS chunks**: Keep bundle hashes deterministic so `npm run check:hash-stability` passes.
- **Update modal in main bundle**: Never lazy-load the update modal (old lazy chunks may no longer exist on the server when updating).
- **Signal logger rule**: Inside reactive `effect` blocks, debug logging must read signals with `.peek()` to prevent infinite logging loops.
- **CodeMirror 6 rules**: Never use vertical `margin` on block widgets (use `padding`), put multiline/block decorations in `StateField` (not `ViewPlugin`), pause decoration updates while `view.composing`, and never use `innerHTML` in widgets.

## 8. Commands & Windows Safety
- `npm run typecheck` — Type-check all workspaces (`lint` alias).
- `npm run i18n:extract` / `npm run i18n:check` — Extract and validate UI translation keys.
- `npm test` — Run Vitest via `scripts/vitest.mjs` (normalizes Windows drive letter to uppercase to prevent Vitest duplicate-module loading).
- `npm run build` — Build `@postapad/core` and `@postapad/web`.
- `npm run check:hash-stability` — Verify vendor chunks stay hash-stable across app source edits.
- **Windows worktrees**: Never run `git worktree remove --force` while a `node_modules` junction exists inside the worktree — remove all junctions/symlinks first and confirm 0 remain.
- **Parallel sessions**: Never share one working tree across parallel agent sessions.

## 9. Key Project Documents
- [docs/SPEC.md](docs/SPEC.md) — Track x Phase specification, acceptance criteria, and non-goals.
- [docs/DESIGN.md](docs/DESIGN.md) — Architecture, data formats, security, and platform boundaries.
- [docs/RELEASING.md](docs/RELEASING.md) — Dual-track release, signing, and Pages retention process.
- [docs/MAINTENANCE.md](docs/MAINTENANCE.md) — Refactoring candidates and architectural notes.
- [docs/TODO.md](docs/TODO.md) — Deferred quality tools and tooling backlog.
