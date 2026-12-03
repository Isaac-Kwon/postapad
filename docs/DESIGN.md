# Postapad Architecture & Design (`docs/DESIGN.md`)

> Technical architecture reference for **Postapad**. See [SPEC.md](SPEC.md) for feature scope and acceptance criteria.

## 1. Monorepo Boundaries
```text
packages/core   (pure TS: zero DOM, browser, or Electron imports)
    ▲               ▲
    │               │
apps/web        apps/electron
(Preact PWA)    (Electron shell loading apps/web over app://postapad/)
```
- `apps/web` must never import `electron`. Desktop-specific features (window Always on Top, gather-to-cursor, local directory storage, OS keychain, `agy -p`, OG fetch) are accessed exclusively through a typed `PlatformBridge` interface implemented by `webPlatform` (browser/PWA) and `electronPlatform` (preload IPC).

## 2. Permanent Storage & Origin Namespaces
Defined once in [packages/core/src/constants.ts](../packages/core/src/constants.ts):
- Production origin: `https://postapad.isaack.dev`, `BASE_PATH=/`
- Electron origin: `app://postapad`
- IndexedDB: `postapad-docs` (notes, composite key `(noteId, slotId)`), `postapad-app` (release manifests, active release pointer, recent notes, sticky board layout)
- `localStorage`: `postapad:settings` (read-modify-write JSON preserving unknown keys)
- Cache Storage: `postapad-assets` (content-addressed `__blob/<sha256>` entries)
- `BroadcastChannel`: `postapad:session-<sessionId>`
- Web Locks: `postapad:doc-<idOrHash>`

## 3. Note Data Model & Dual Metadata Persistence
Internally (`postapad-docs`), each note stores structured `meta`, `body` (UTF-8 LF Markdown), `attachments`, and optional `revisions`.

When exporting or syncing to a filesystem directory, Postapad supports two user-selectable formats (`metadataFormat`):
1. **`frontmatter` (default)**: Single `.md` file with deterministic YAML frontmatter (`id`, `title`, `created`, `updated`, `topics`, `group`, `color`, `shape`, `codeMode`, `formatVersion`, optional `sourceFile`, `authors`, `revHash`).
2. **`sidecar`**: Untouched `.md` body plus `<basename>.meta.json`.

Import auto-detects both formats. Device-specific UI state (sticky-board coordinates, detached window bounds, scroll offsets) is stored separately in app-local metadata (`.postapad/board.json` in directory mode or `postapad-app` IndexedDB) so cloud folder syncs avoid unnecessary conflicts.

## 4. Three-Mode Editor Architecture (`EditorAdapter`)
All formatting commands, selection helpers, undo boundaries, and IME state sit behind a single `EditorAdapter` interface:
- **Plain Text (`markdown`)**: CodeMirror 6 (separate `vendor-codemirror` chunk). Byte-exact Markdown.
- **Semi-WYSIWYG (`formatted`)**: Same CodeMirror 6 instance with live `StateField` decorations revealing syntax only under the active cursor/selection. Byte-exact Markdown.
- **Full WYSIWYG (`wysiwyg`)**: Lazy-loaded ProseMirror (`vendor-prosemirror` chunk) using `prosemirror-markdown`. Never exposes raw Markdown delimiters while editing; serializes to normalized CommonMark on edit/save.

## 5. Security Baseline
- Strict CSP in `<meta http-equiv="Content-Security-Policy">` (and response headers on Electron) with 0 violations verified in every E2E test.
- Zero external requests by default; all fonts/icons/libraries bundled.
- Zero `innerHTML` with user or imported content.
- Electron `BrowserWindow`: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, path-traversal-guarded `routing.ts`, external links forced to `shell.openExternal`.
- External URLs passed via hash fragments (`#file=...`) rather than query strings to avoid server logs.

## 6. Design System & Theme Architecture
- Single `tokens.css` defining shared semantic defaults, with minimal delta overrides for `data-theme`, `data-style`, `data-accent`, and `data-contrast="high"`.
- Synchronous theme boot before first paint to prevent FOUC, plus `@media (prefers-color-scheme: dark)` skeleton styling.
- Automated WCAG contrast check across the full appearance matrix.

## 7. Extensibility Hooks (Built In Early)
- **Command Registry**: All menu items, toolbar buttons, context menus, and future plugin actions dispatch through string command IDs.
- **`DocumentStore` & `FileSource`**: Swappable persistence backends (IndexedDB/OPFS -> Electron local directory -> future sync/remote backends).
- **Revision Hash Hook**: Optional `revHash` / `prevHash` fields reserved in core note metadata for Phase 5 tamper-evident history.
