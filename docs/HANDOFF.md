# Postapad Session Handoff & Remaining Roadmap (`docs/HANDOFF.md`)

> Last updated: 2026-12-03
> Read [AGENTS.md](../AGENTS.md) and [docs/SPEC.md](SPEC.md) first in the next session.

## 1. Completed Waves
- **Wave 0 (`85e5e34`) — Phase 0 Foundation**:
  - Monorepo workspaces (`packages/core`, `apps/web`, `apps/electron`), permanent identifiers (`Postapad`, `postapad`, `https://postapad.isaack.dev`, `BASE_PATH=/`, `app://postapad`), `.gitattributes`, `.gitignore` (`samples/private/` isolated), MIT `LICENSE`, `AGENTS.md`, `CLAUDE.md`.
  - Baseline docs (`README.md`, `README.ko.md`, `docs/SPEC.md`, `docs/DESIGN.md`, `docs/RELEASING.md`, `docs/MAINTENANCE.md`, `docs/TODO.md`, bilingual GitHub issue templates).
  - Tooling scripts (`scripts/vitest.mjs`, `scripts/i18n-extract.mjs`, `scripts/check-hash-stability.mjs`, `scripts/package-inventory.mjs`, `scripts/third-party-notices.mjs`) and `.github/workflows/ci.yml`.
- **Wave 1 (`cb4c5b0`) — Phase 1 Identity, Storage, Security & Note Format Core (`@postapad/core@0.2.0`, `@postapad/web@0.2.0`)**:
  - `@postapad/core`: ULID (`ulid.ts`), single-source brand (`brand.ts`), selectable `frontmatter | sidecar` note serializer/parser + CommonMark AST round-trip tests (`note/format.ts`), unified settings schema + legacy migration + import diff (`settings/schema.ts`), pure storage interfaces (`storage/interfaces.ts`).
  - `@postapad/web`: `postapad:settings` RMW store (`settings-store.ts`), IndexedDB (`postapad-docs`/`postapad-app`) + OPFS blob store with IDB fallback + Postapad-only usage measurement (`idb-store.ts`), 500ms `DebouncedNoteSaver` with `visibilitychange`/`pagehide` flush (`debounced-saver.ts`), URL/DOM security helpers (`sanitize.ts`), PWA `manifest.webmanifest`, origin-safe `sw.js`, zero-dep PNG/SVG icon generator (`scripts/generate-icons.mjs`).
  - Playwright E2E (`playwright.config.ts`, `e2e/security-and-pwa.spec.ts`) asserting 0 CSP violations, 0 console/page errors, XSS inertness, external link non-navigation, RMW key preservation, and manifest/icon integrity.
- **GitHub Pages Deploy Setup (this commit)**:
  - `.github/workflows/deploy-pages.yml` + `apps/web/public/CNAME` (`postapad.isaack.dev`).
  - **One-time repo setup needed on GitHub**: `Settings ▸ Pages ▸ Build and deployment ▸ Source: GitHub Actions`, and ensure DNS `CNAME` for `postapad.isaack.dev` points to `isaac-kwon.github.io` (with Enforce HTTPS enabled).

## 2. Immediate Next Waves (Pick Up Here)

### Wave 2A — Phase 2 Part 1: Design System, Command Registry & 3-Mode Editor
- **Design System & Accessibility** *(lighter model suitable for CSS/tokens + contrast script)*:
  - `apps/web/src/styles/tokens.css` (shared defaults + delta overrides for `data-theme`, `data-style`, `data-accent`, `data-contrast="high"`), `theme.ts` synchronous FOUC-free boot.
  - Bundled UI font (Pretendard OFL subset + register in `scripts/third-party-notices.mjs`).
  - Inline SVG `<IconButton>` with `aria-label` + shortcut tooltip.
  - `scripts/check-contrast.mjs` validating WCAG text >= 4.5:1 and UI >= 3:1 across all appearance combinations (add to `ci.yml`).
- **Command Registry, Menubar, IME Shortcuts & UI Zoom** *(stronger model for IME/shortcut edge cases)*:
  - Single command registry driving Menu bar (`File / Edit / View / Go / Notes / Help`), toolbar, context menu, and shortcuts.
  - IME-safe key matching (`event.code` fallback for CJK/Alt + 300ms `compositionend` guard), forbidden shortcut exclusion, `Ctrl+Alt+Arrow` panel focus, `90%–200%` UI Zoom (`Mod+=`, `Mod+-`, `Mod+0`), `?` shortcut modal.
- **3-Mode Editor (`EditorAdapter`)** *(stronger model)*:
  - Separate `vendor-codemirror` chunk (`@codemirror/*`): Plain Text (`markdown`) + Semi-WYSIWYG (`formatted`, `StateField` decorations, pause while `view.composing`, padding not vertical margin, zero `innerHTML`).
  - Formatting toolbar + single-undo toggle commands (`Mod+B/I/E/Shift+X/Shift+7/8/9/Enter/Shift+.`), smart list continuation, `Tab`/`Shift+Tab` + `Esc`->`Tab` focus escape, code-block vs whole-note code mode toggle, `[Label]` chips with strikethrough-resolved state (`~~[긴급]~~`), read-only Full View (modal/split/window).
  - Lazy-loaded `vendor-prosemirror` chunk (`prosemirror-*` + `prosemirror-markdown`): Full WYSIWYG mode serializing back to normalized Markdown.
  - Remember to update `apps/web/vite.config.ts` `manualChunks` so `vendor-codemirror` and `vendor-prosemirror` stay hash-stable!

### Wave 2B — Phase 2 Part 2: Postapad Core Memo UX, Sticky Board, Sharing & Mobile
- **Sidebar & Note Organization**: List with created/updated sort, instant search, topic filters, note groups, per-note color & shape customization.
- **Sticky-Note Board**: Freeform draggable canvas sharing the exact same note records (coordinates stored in app-local metadata).
- **Cross-Note Views**: Global label aggregator (`[중요]`, `[긴급]`, active vs resolved strikethrough), global checkbox aggregator, note quoting + comment + link network graph.
- **Attachments & Opt-in Links**: Editable inline text embeds, sidebar drag-drop file -> note (`sourceFile`), binary attachments (PDF etc.) opening in separate viewer on double-click, opt-in link preview / YouTube embed (default OFF).
- **Offline Sharing**: Single/multi/all selection -> `.md` bundle, `.zip`, AES-GCM password-encrypted share, multi-frame animated QR transmit/receive.
- **Cat Companion 🐱**: Opt-in toggleable widget in settings.
- **Onboarding, Recent Docs & Mobile/iOS PWA**: Non-blocking 3-step card, optional author name, recent notes retention manager, iOS safe-area/blur/bottom-sheet/file-input/Web-Share fixes + `docs/manual-test-ios.md`.

### Wave 3 — Phase 3: Differential Updates, Multi-Window & Electron Desktop Shell
- Content-addressed SHA-256 `release-manifest.json` + ed25519 `.sig`, shared `__blob/<sha256>` cache, main-bundle-only Update Modal (never lazy-loaded), 15s `"booted"` auto-rollback, `scripts/pages-retain.mjs` (wire into `deploy-pages.yml`).
- Multi-window detached notes (`BroadcastChannel` + Web Locks, re-focus already detached note from sidebar, `?rel=` release sync).
- `apps/electron` shell (`app://postapad/`, `routing.ts` traversal tests, dual-track updates, WCO on all windows, OS keychain `safeStorage`, **Always on Top**, **gather detached windows near cursor**, **local directory sync (`fs.watch`)**, local opt-in OG fetcher, Electron E2E).

### Wave 4 — Phase 4: Operations, Trust, Diagnostics & Offline Manual
- Settings JSON backup/restore UI with version diff & API key protection.
- About & Licenses modal (`THIRD_PARTY_NOTICES.txt` + runtime package inventory + opt-in GitHub star).
- Side-effect-first debug logger (`.peek()` only inside reactive `effect`s), 5,000-entry ring buffer, interactive PII scrubber, prefilled GitHub issue link.
- Zero-JS static offline manual (`/manual/<lang>/`, `manual/topics.ts`, `manual:check`) + zero-trace in-app tutorial.

### Wave 5 — Phase 5: AI, Relay/Collaboration, One-Cushion & Ecosystem
- Opt-in BYO-Key LLM (OpenAI-compatible, Claude, Ollama, Electron `agy -p`), background queue, editable harness, inline `Alt+Enter`/`Esc` suggestions, built-in skills (cleanup, style normalization, cross-note connections, Beamer export) & local MCP RAG server.
- Direct offline Beamer (`.tex`) exporter.
- Open-source self-hostable signaling-only Vercel relay (E2EE P2P, mobile-flaky-network resilient), CRDT real-time co-editing, Nearby Share.
- One-cushion remote access (Tailscale / signaling relay) with strict exclusive lock + SSH-key/QR auth.
- Plugin API, external note app import/export, Flagmark integration, opt-in tamper-evident revision hash chain.

## 3. Operational Notes for Next Session
- **Git push on Windows**: Non-interactive agent shells cannot unlock Windows GCM; commit waves locally and ask the user to run `git push origin main` in their interactive terminal when ready.
- **Orchestration tip**: Split each wave into disjoint file sets — assign core parsers/editors/security invariants to a higher-tier model (`inherit`/`pro`), and CSS/tests/scaffolding/PWA boilerplate to a faster model (`flash`).
- **Versioning reminder**: Every commit with user-visible changes must bump affected workspace `package.json`, sync `package-lock.json` (`npm install --offline --package-lock-only`), and prepend an `en`+`ko` entry in `apps/web/release-notes.json`.
