# CLAUDE.md

Read and follow [AGENTS.md](AGENTS.md) before making any changes in this repository.

## Quick Verification Checklist
```bash
npm run typecheck
npm run i18n:check
npm test
npm run build
npm run check:hash-stability
```

## Critical Reminders
- Never touch `samples/private/` without explicit user instruction; CI and tests only use `fixtures/`.
- Never call `t()` in exported user file formatters.
- Never change permanent identifiers (`postapad`, `app://postapad`, `https://postapad.isaack.dev`).
- Bump affected workspace version + `package-lock.json` + `apps/web/release-notes.json` in the same commit for user-visible changes.
- Always run tests via `npm test` (`scripts/vitest.mjs`) on Windows.
