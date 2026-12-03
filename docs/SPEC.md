# Postapad Specification (`docs/SPEC.md`)

> Canonical specification for **Postapad** (`https://postapad.isaack.dev`, `Isaac-Kwon/postapad`).
> Organized as a **Track × Phase** matrix with explicit **Non-goals**, prerequisites, architectural decision rationales, and numbered **Acceptance Criteria (`AC-*`)**.

---

## 0. Non-goals & Explicit Deferrals (Scope Guard)

To keep Postapad fast, private, and shippable without scope creep:

1. **No mandatory backend or hosted user accounts**: Postapad is strictly local-first. Any relay/sync/one-cushion server introduced in later phases must remain 100% opt-in and self-hostable.
2. **No direct `file://` execution**: PWA APIs (`crypto.subtle`, Service Worker, OPFS, Web Locks) require HTTPS or `localhost`.
3. **No third-party analytics, telemetry, or external font/CDN fetches**: Everything required to render and edit notes is bundled offline.
4. **No unofficial/ToS-violating ChatGPT web-session scraping**: AI integration supports official BYO-Key APIs (OpenAI-compatible, Claude, local Ollama/LM Studio) and local CLI (`agy -p` on Electron). Official OAuth flows may be added only if a public, documented client flow is supported without leaking secrets.
5. **No OS-level window superpowers in browser PWA**: Always-on-Top, gathering detached OS windows to the cursor, and direct filesystem folder sync are Electron-only capabilities behind the `platform` abstraction.

---

## 1. Key Architectural Decisions & Rationales

| ID | Decision | Rationale |
| --- | --- | --- |
| **AD-1** | Permanent slug `postapad`, domain `https://postapad.isaack.dev`, `BASE_PATH=/`, Electron `app://postapad` | Locking identity before first release prevents IndexedDB/localStorage data loss and avoids same-origin SW collisions. |
| **AD-2** | Stack: Preact + `@preact/signals` + Vite + TypeScript + npm workspaces | Minimal bundle footprint (~6 kB gzip), fine-grained reactivity for sticky-board dragging & cross-note aggregations, native `.peek()` support for loop-free debug logging. |
| **AD-3** | Three editor modes via `EditorAdapter`: CodeMirror 6 (Plain Text + Semi-WYSIWYG) + lazy-loaded ProseMirror (Full WYSIWYG) | Guarantees byte-exact Markdown round-trip in Plain/Semi modes while fulfilling true Full WYSIWYG without bloating the initial bundle. Full WYSIWYG normalizes Markdown on save by explicit contract. |
| **AD-4** | Selectable metadata persistence: `frontmatter` (YAML, default) or `sidecar` (`.meta.json`), structured inside IndexedDB | Lets users choose single-file portability (frontmatter) or untouched `.md` body files (sidecar); importer auto-detects both. Device-local state (board coordinates, window bounds, binary caches) stays in app-local metadata to minimize sync conflicts. |
| **AD-5** | Dual-track updates (`web-v*` content-addressed SHA-256 manifest + `v*` Electron shell) | Web fixes ship instantly to both PWA and desktop without full installer downloads; GitHub Releases stays exclusively for Electron shell (`electron-updater`). |
| **AD-6** | Pure `@postapad/core` with zero DOM/Electron imports | Enables deterministic unit tests, shared serialization/update logic across web/desktop/CLI/MCP, and clean refactoring. |

---

## 2. Track × Phase Delivery Matrix

### Phase 0 — Repository Governance, Monorepo & CI (Foundation)
- **Prerequisites**: None.
- **Tracks**:
  - **T0.1 Workspace & Hygiene**: `packages/core`, `apps/web`, `apps/electron` monorepo, `.gitattributes` (LF + binary), `.gitignore` (`samples/private/` hard isolation), `LICENSE` (MIT + SPDX), `AGENTS.md`, `CLAUDE.md`.
  - **T0.2 Documentation Baseline**: `README.md`, `README.ko.md`, `docs/SPEC.md`, `docs/DESIGN.md`, `docs/RELEASING.md`, `docs/MAINTENANCE.md`, `docs/TODO.md`, bilingual GitHub issue templates.
  - **T0.3 Tooling & CI**: `scripts/vitest.mjs` (Windows uppercase drive normalizer), `scripts/i18n-extract.mjs` (`--check`), `scripts/check-hash-stability.mjs`, `scripts/package-inventory.mjs`, `scripts/third-party-notices.mjs`, `.github/workflows/ci.yml`.
- **Acceptance Criteria**:
  - `AC-001`: `npm run typecheck`, `npm run i18n:check`, `npm test`, `npm run build`, and `npm run check:hash-stability` all exit 0 on a clean checkout.
  - `AC-002`: `packages/core` has zero DOM, browser, or Electron imports.
  - `AC-003`: `samples/` is ignored by git and `fixtures/` contains only public test data.

### Phase 1 — Identity, Storage, Security & Note Format Core
- **Prerequisites**: Phase 0 (`AC-001`–`AC-003`).
- **Tracks**:
  - **T1.1 Note Model & Serialization (`packages/core`)**: Immutable ULID note ID, `frontmatter` and `sidecar` serializers/parsers, auto-detecting importer, `export(import(file))` byte-exact round-trip (CommonMark AST verified), language-independent output (no `t()`), optional revision/edit history metadata with author attribution, and tamper-evident hash-chain extension hook.
  - **T1.2 Settings Schema (`packages/core`)**: Single `settings/schema.ts` with `normalizeSettings`, legacy ID migration map, `metadataFormat`, editor mode, retention mode, appearance & tag presets.
  - **T1.3 Local Storage Layer (`apps/web`)**: `DocumentStore` / `FileSource` abstractions backed by `postapad-docs` IndexedDB (composite key `(noteId, slotId)`), `postapad-app` IndexedDB, OPFS binary blob store (IndexedDB fallback), `postapad:settings` read-modify-write `localStorage`, 500ms debounced save + immediate flush on `visibilitychange`/`pagehide`, `onversionchange` handling.
  - **T1.4 PWA Shell & Security Baseline**: `manifest.webmanifest` (`id`, `scope`, `launch_handler`, `file_handlers`, `display_override`), Service Worker skeleton scoped to `postapad-assets`, strict CSP, Playwright E2E harness (Chromium + WebKit) asserting 0 CSP violations and 0 console/page errors, XSS `<script>` inertness test, external link non-navigation test.
- **Acceptance Criteria**:
  - `AC-101`: Unit tests prove `export(import(note))` round-trip byte identity across edge cases (`---`, unclosed code fences, Korean/English UTF-8) in both `frontmatter` and `sidecar` formats regardless of UI locale.
  - `AC-102`: E2E suite runs against `npm run preview` with `securitypolicyviolation === 0` and unexpected console/page errors `=== 0`.
  - `AC-103`: `navigator.storage.persist()` is requested and app/user storage sizes are computed strictly from `postapad`-scoped stores (never raw `navigator.storage.estimate()`).

### Phase 2 — PWA 1.0 Core Shell, 3-Mode Editor & Postapad Domain UX
- **Prerequisites**: Phase 1 (`AC-101`–`AC-103`).
- **Tracks**:
  - **T2.1 Design System & Accessibility**: `tokens.css` (shared defaults + delta overrides), `system | light | dark`, accent presets, independent high-contrast mode (`data-contrast="high"`), UI styles (`professional | fancy | minimal`), bundled font (Pretendard OFL), inline SVG `<IconButton>`, single-source brand icon pipeline (`scripts/generate-icons.mjs`), automated WCAG contrast check (`scripts/check-contrast.mjs`, text >= 4.5:1, UI >= 3:1), FOUC-free boot.
  - **T2.2 Command Registry, Shortcuts & UI Zoom**: Single command registry driving Menu bar (`File/Edit/View/Go/Notes/Help`), toolbar, context menus, and shortcuts; IME-safe key matching (`event.code` fallback + `compositionend` 300ms guard); forbidden shortcut enforcement; `Ctrl+Alt+Arrow` panel navigation; `90%–200%` UI Zoom.
  - **T2.3 Three-Mode Editor (`EditorAdapter`)**:
    - CodeMirror 6 (separate `vendor-codemirror` chunk): Plain Text (`Markdown`) & Semi-WYSIWYG (`Formatted`), code-block vs whole-note code mode toggle, formatting toolbar & single-undo toggle commands, smart list/checklist continuation, `Tab`/`Shift+Tab` indent + `Esc`->`Tab` focus escape, quote/code rendering, `[Label]` colored chips with strikethrough-resolved state (`~~[긴급]~~`), read-only Full View (modal/split/window).
    - Full WYSIWYG (lazy `vendor-prosemirror` chunk): Pure ProseMirror + `prosemirror-markdown`, seamless editing without exposing Markdown tokens, normalized Markdown save.
  - **T2.4 Sidebar, Groups, Sticky Board & Note Styling**: Sidebar list with created/updated sort, instant search, topic filtering, note groups; per-note color & shape customization; freeform **Sticky-Note Board** where notes can be pulled out, arranged, and dragged smoothly.
  - **T2.5 Cross-Note Labels, Checkboxes & Linking**: Global label aggregator (e.g., all `[중요]`/`[긴급]` items, active vs resolved strikethrough), global checkbox aggregator across all notes, note quoting with comments, and interactive note-link network view.
  - **T2.6 Attachments & Opt-in Links**: Embed editable text files inline inside notes; drag-and-drop text files onto sidebar to create a note storing `sourceFile`; attach general files (PDF, images, etc.) with double-click dedicated viewer; opt-in link attachment previews (disabled by default; YouTube embed / open-in-new-window option).
  - **T2.7 Offline Sharing**: Select single / multiple / all notes; export as `.md` collection, `.zip`, password-encrypted archive (Web Crypto AES-GCM), or animated multi-frame QR code transmit/receive.
  - **T2.8 Cat Companion 🐱**: Lightweight, toggleable cat companion widget (opt-in/off in settings) that reacts to writing/milestones without cluttering or blocking editing.
  - **T2.9 First-Run Onboarding, Recent Notes & Mobile/iOS PWA**: Non-blocking 3-step welcome card, optional author name, privacy banner, recent notes manager (retention modes, per-note size, delete scopes), iOS/iPadOS safe-area/blur/bottom-sheet/file-input/Web-Share fixes + `docs/manual-test-ios.md`.
- **Acceptance Criteria**:
  - `AC-201`: All `UI style × theme × accent × high-contrast` combinations pass `scripts/check-contrast.mjs`.
  - `AC-202`: A first-time user can create/open a note, edit across all 3 editor modes, apply labels/checkboxes, arrange on the sticky board, and export without external instructions.
  - `AC-203`: Korean IME composition does not drop/duplicate characters on navigation or formatting shortcuts, and CM6 decorations pause while `view.composing`.
  - `AC-204`: Mobile layout preserves all desktop metadata/board coordinates byte-for-byte on edit and save.

### Phase 3 — Differential Updates, Multi-Window & Electron Desktop Shell
- **Prerequisites**: Phase 2 (`AC-201`–`AC-204`).
- **Tracks**:
  - **T3.1 Content-Addressed SHA-256 Updates & Auto-Rollback**: `release-manifest.json` + ed25519 `.sig`, shared `__blob/<sha256>` cache, streaming differential download with resume/cancel, main-bundle-only Update Modal (never lazy-loaded) showing size diff, skipped release notes (`en`/`ko`), and npm package diff, session-preserving reload, 15s `"booted"` auto-rollback, `scripts/pages-retain.mjs`, hash-stability CI gate.
  - **T3.2 Multi-Window Detached Notes**: Detach individual note to separate window (`BroadcastChannel("postapad:session-...")` + `navigator.locks("postapad:doc-...")`), heartbeat/closing lifecycle, opener release pinning (`?rel=`), source-tagged loop prevention, focusing an already-detached note window when clicked in sidebar.
  - **T3.3 Electron Desktop Shell (`apps/electron`)**: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `app://postapad/` privileged protocol with unit-tested path-traversal-safe `routing.ts`, dual-track updates (signed web layer + `electron-updater` shell), Window Controls Overlay (all windows including detached/aux windows), OS keychain (`safeStorage`), Electron E2E with ephemeral ed25519 test key.
  - **T3.4 Desktop-Native Postapad Features**:
    - Detached note **Always on Top** toggle.
    - **Gather all detached windows near cursor** button & global/app shortcut.
    - **Local Directory Storage Mode** (human-browsable `.md` tree compatible with Dropbox/iCloud/Syncthing, `fs.watch` live reload preserving cursor/scroll, selectable `frontmatter | sidecar`).
    - OS file associations, jump list recent notes, opt-in local OpenGraph metadata fetcher via main process.
- **Acceptance Criteria**:
  - `AC-301`: Web E2E verifies differential download, cancel/resume, package diff display, 15s boot-failure auto-rollback, and multi-window sync.
  - `AC-302`: Electron E2E verifies ed25519 signature rejection on tampering, valid web-layer update + fallback to bundled layer, external link interception (`shell.openExternal`), and WCO CSS rules on every window variant.
  - `AC-303`: Local directory sync preserves both `frontmatter` and `sidecar` modes cleanly without orphaned files.

### Phase 4 — Operations, Trust, Diagnostics & Offline Manual
- **Prerequisites**: Phase 3 (`AC-301`–`AC-303`).
- **Tracks**:
  - **T4.1 Settings JSON Backup/Restore**: Version-diff preview (ignore unknown keys, preserve missing keys, never export keychain secrets, opt-in plaintext API key checkbox with warning, password-manager autocomplete suppression).
  - **T4.2 About Dialog & Supply-Chain Transparency**: Brand mark, web/shell versions, build/commit stamp, open-source table, `THIRD_PARTY_NOTICES.txt` (npm + bundled fonts/assets + Chromium license), opt-in online GitHub star badge.
  - **T4.3 Debug Info, Input Tracing & PII Scrubber**: Side-effect-first logger in `main.tsx` using `.peek()`, opt-in 5,000-entry ring buffer (`errors | warnings | info | verbose`, locked level while recording, merged with Electron `shell.log`), never logs user note text/filenames/API keys, interactive PII scrubber (`<user-1>`, `<file-1>.md`, etc.), pre-filled GitHub Issue link.
  - **T4.4 Offline Static Manual & Zero-Trace Tutorial**: Single `manual/topics.ts` registry, zero-JS static HTML manual at `/manual/<lang>/`, `manual:check` staleness/anchor validator, per-language manifest groups, zero-trace interactive tutorial sandbox.
- **Acceptance Criteria**:
  - `AC-401`: PII scrubber unit tests verify redaction of OS paths, emails, IPs, URLs, hostnames, and filenames; debug log never records note body content.
  - `AC-402`: Zero broken manual topic links across `en` and `ko`, and zero storage artifacts remain after exiting the in-app tutorial.

### Phase 5 — AI, Collaboration, Relays & Ecosystem Extensions
- **Prerequisites**: Phase 4 (`AC-401`–`AC-402`).
- **Tracks**:
  - **T5.1 BYO-Key LLM & Harness**: Opt-in provider abstraction (Claude, OpenAI-compatible, Ollama/LM Studio, Electron `agy -p`), background task queue, inline single-line diff suggestions (`Alt+Enter` accept / `Esc` reject, never auto-insert), collapsed reasoning view, editable harness/prompts/tools with per-field reset & payload inspector.
  - **T5.2 Built-in AI Skills & MCP RAG**: Note organizer, pasted-Markdown style normalizer, cross-note connection finder, **Beamer LaTeX slide exporter** (direct template + AI-assisted conversion), and local **MCP server** exposing notes for RAG.
  - **T5.3 Opt-in Signaling Relay, Real-time Collaboration & Nearby Share**: Open-source self-hostable (Vercel-ready) signaling-only relay (payload stays E2EE peer-to-peer, never passes through relay), short-code peer auth, unstable-mobile-network reconnect/retry state machine, CRDT real-time co-editing, local Nearby Share.
  - **T5.4 One-Cushion Remote Host Access**: Tailscale direct host mode and relay-brokered home-desktop access with **strict exclusive lock** (preventing simultaneous open edits across home & mobile), SSH-key/QR pairing.
  - **T5.5 Ecosystem, Plugins & Integrity**: Plugin API (framework-agnostic DOM/command/panel slots), import/export adapters for other note apps, **Flagmark (`https://flagmark.isaack.dev`)** integration, and opt-in tamper-evident note hash chain (append-only revision chain).
- **Acceptance Criteria**:
  - `AC-501`: Zero AI UI elements appear until explicitly configured and enabled by the user.
  - `AC-502`: Relay server never receives decrypted note payloads; mobile network drop/reconnect recovers without data loss.
  - `AC-503`: One-cushion mode blocks concurrent write sessions on the same note with an explicit lock conflict dialog.
