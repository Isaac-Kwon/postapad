# Postapad Maintenance & Refactoring Notes (`docs/MAINTENANCE.md`)

Track architectural debt, refactoring candidates, and watchpoints here so they are addressed intentionally rather than accumulating silently.

## Watchpoints
- **Vendor chunk isolation**: Keep `vendor-preact`, `vendor-codemirror` (Phase 2), and `vendor-prosemirror` (Phase 2) strictly free of app-code imports so `npm run check:hash-stability` stays green.
- **Update modal bundle placement**: When implementing Phase 3 updates, keep the Update Modal strictly inside the main entry bundle (never lazy-loaded).
- **WCO header parity**: Every auxiliary window (`?view=full`, `?view=note`, `?view=ai`, etc.) must share the same Window Controls Overlay drag/inset CSS rules as the main window.
- **Editor adapter parity**: Ensure any new formatting command works consistently across CodeMirror 6 (Plain/Semi) and ProseMirror (Full WYSIWYG) and executes as a single undo step.
- **Signal logger discipline**: Verify all debug logging inside Preact `effect()` blocks uses `.peek()` exclusively.

## Refactoring Candidates
_(None yet — Phase 0 baseline.)_
