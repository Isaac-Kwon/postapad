# Postapad

> **한국어 문서**: [README.ko.md](README.ko.md)

A **local-first** cross-platform Markdown note-taking and sticky-board application (PWA + Electron desktop shell), deployed at **https://postapad.isaack.dev**.

Your notes live on your device — no mandatory cloud account, no analytics, and zero external network requests by default.

## What Postapad Does
- **Three-mode Markdown editor**: Plain Text (CodeMirror 6), Semi-WYSIWYG / Formatted (CodeMirror 6 live decorations with byte-exact Markdown round-trip), and Full WYSIWYG (lazy-loaded ProseMirror serializing back to normalized Markdown).
- **Sticky-note board & multi-window**: Organize notes in a sidebar (sort by created/updated, search, topics, groups) or pull them out onto a freeform sticky board — and detach individual notes into separate windows (with Always on Top & gather-to-cursor on Electron desktop).
- **Labels, checkboxes, and note linking**: Insert `[중요]`/`[긴급]`-style labels with shortcuts, strike through resolved labels without deleting them, aggregate all labels and checkboxes across notes, and quote/link notes into a network.
- **Attachments & offline sharing**: Embed editable text files, attach binary files (PDFs open in a separate viewer on double-click), and share via `.md`, `.zip`, password-encrypted archives, or animated multi-frame QR codes.
- **Selectable metadata format**: Store/export metadata as either **YAML Frontmatter** or **Sidecar JSON** (`.meta.json`), auto-detected on import.
- **Opt-in desktop & advanced extensions**: Local folder sync (Dropbox/iCloud/Syncthing) on Electron, BYO-Key LLM harness/skills, MCP RAG server, Beamer export, opt-in link previews, open-source signaling relay, and a toggleable cat companion.

## Quick Start
- **Web / PWA**: Open `https://postapad.isaack.dev` in a modern browser over HTTPS (or install as a PWA / iOS Home Screen app). Direct `file://` opening is not supported (`crypto.subtle` and Service Worker require a secure origin).
- **Local development**:
  ```bash
  npm ci
  npm run dev
  ```

## Output File Format Contract
- Exported Markdown and metadata files are **strictly independent of the UI language** (formatters never call `t()`).
- Two selectable metadata modes:
  1. `frontmatter` (default): Self-describing YAML frontmatter (`id`, `title`, `created`, `updated`, `topics`, `group`, `color`, `shape`, `formatVersion`, optional `sourceFile` & `authors`) followed by UTF-8 LF Markdown body.
  2. `sidecar`: Pure UTF-8 LF `.md` body plus a sibling `<basename>.meta.json` file.
- Plain Text and Semi-WYSIWYG edits preserve Markdown **byte-for-byte** across `export(import(file))` (aside from updated timestamps/export history lines). Full WYSIWYG edits serialize to canonical CommonMark.

## Keyboard Shortcuts
- `?` — Open shortcut cheat sheet (shows `⌘`/`⌥` on macOS).
- `Mod+S` — Export / save active note.
- `Mod+B` / `Mod+I` / `Mod+E` / `Mod+Shift+X` — Bold / Italic / Inline code / Strikethrough.
- `Mod+Shift+8` / `Mod+Shift+7` / `Mod+Shift+9` / `Mod+Enter` — Bullet / Numbered / Checklist / Toggle checkbox.
- `Alt+U` — Open update dialog when a new version is available.
- `Mod+=` / `Mod+-` / `Mod+0` — Interface size (90%–200%).
- `Ctrl+Alt+Arrow` — Move focus between panels; `Esc` then `Tab` always escapes the editor.

## Storage & Data Loss Warnings
- **Local storage only**: In the web/PWA version, notes are stored in your browser's IndexedDB/OPFS and `localStorage` (`postapad:*`). Clearing site data or uninstalling the browser deletes stored notes.
- **Safari / iOS 7-day eviction**: Safari may evict script-writable storage after 7 days without visiting if not installed to the Home Screen. Add Postapad to your Home Screen and request persistent storage.
- **Regular backups**: Export your notes (`.zip` / `.md`) and settings (`.json`) regularly.
- **PWA vs Electron storage separation**: The web PWA (`https://postapad.isaack.dev`) and the Electron desktop app (`app://postapad`) do **not** share browser storage automatically. Use export/import or Electron's local directory mode to move data between them.

## Same-Origin App Non-Isolation Notice
Postapad is hosted on its own dedicated subdomain (`https://postapad.isaack.dev`) and scopes all storage keys, IndexedDB databases, Cache Storage buckets, `BroadcastChannel` names, and Web Locks under the `postapad` prefix. If you self-host Postapad on a shared origin with other web apps, note that browsers do not isolate `localStorage`, IndexedDB, or Service Worker origins between apps on the same origin.

## Known Limitations
- Web/PWA cannot set OS-level Always on Top, move detached windows to global cursor coordinates, run local CLI tools (`agy -p` / stdio MCP), or directly fetch cross-origin OpenGraph metadata without a desktop shell or explicit opt-in proxy.
- Full WYSIWYG mode normalizes Markdown syntax on save; use Plain Text or Semi-WYSIWYG when byte-exact formatting must remain untouched.

## Supported Platforms

| Platform | Runtime | Status |
| --- | --- | --- |
| Windows / macOS / Linux | Chromium / Firefox / Safari PWA | Phase 1–2 (Primary) |
| iOS / iPadOS / Android | Home Screen PWA | Phase 2 (Mobile-adapted) |
| Windows / macOS / Linux | Electron Desktop Shell (`app://postapad`) | Phase 3 |

## UI Languages
- Auto-detected from browser preferences (fallback: `en`).
- Currently supported: **English (`en`)**, **Korean (`ko`)**.

## Feedback & Bug Reports
Please file bugs or feature requests on [GitHub Issues](https://github.com/Isaac-Kwon/postapad/issues). Remember that GitHub issues are public — use the in-app **Help ▸ Debug information** PII scrubber before pasting logs.

## Repository Structure
- `packages/core` — Pure TypeScript domain models, note serializers/parsers, settings schema, update manifest logic (zero DOM/Electron dependencies).
- `apps/web` — Preact + `@preact/signals` + Vite + CodeMirror 6 + lazy-loaded ProseMirror PWA.
- `apps/electron` — Electron desktop shell hosting the exact same `@postapad/web` build.
- `fixtures/` — Public test fixtures used by Vitest and Playwright.
- `scripts/` — Build, test, i18n, hash-stability, package inventory, and third-party notice scripts.
- `docs/` — [SPEC.md](docs/SPEC.md), [DESIGN.md](docs/DESIGN.md), [RELEASING.md](docs/RELEASING.md), [MAINTENANCE.md](docs/MAINTENANCE.md), [TODO.md](docs/TODO.md).

## Development & Testing
```bash
npm ci
npm run typecheck
npm run i18n:check
npm test
npm run build
npm run check:hash-stability
```

## License
[MIT License](LICENSE) — every source file carries an `SPDX-License-Identifier: MIT` header.
