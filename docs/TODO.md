# Postapad Deferred Tooling & Quality Backlog (`docs/TODO.md`)

Quality and governance tools deferred from initial bootstrap to adopt as the codebase grows:

- [ ] **Git hooks (`lefthook` or `husky`)**: Pre-commit guard blocking any staged files under `samples/`, running `npm run i18n:check`, and warning if user-facing files changed without a version bump.
- [ ] **Boundary & cycle checker (`dependency-cruiser`)**: Enforce `@postapad/core` zero-DOM/Electron invariant and prevent circular imports.
- [ ] **Dead-code scanner (`knip`)**: Detect unused files, exports, and dependencies.
- [ ] **Duplicate code detector (`jscpd`)**: Catch duplicated UI/CSS/editor logic across views.
- [ ] **Bundle budget gate (`size-limit`)**: Guard main bundle and vendor chunk sizes in CI.
- [ ] **Accessibility audit (`@axe-core/playwright`)**: Automated WCAG audit alongside `scripts/check-contrast.mjs`.
- [ ] **Visual regression testing**: Playwright `toHaveScreenshot` baselines across themes and sticky-board layouts.
- [ ] **Vulnerability scanning**: `OSV-Scanner` and Dependabot configuration.
