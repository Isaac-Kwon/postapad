# Postapad Releasing Guide (`docs/RELEASING.md`)

> **이중 트랙 릴리스 안내 (EN / KO)**

## 1. Dual-Track Versioning / 이중 트랙 버전 관리
Postapad versions its workspaces independently:
- **Web App (`@postapad/web`)**: Tagged as `web-v<semver>` (deployed to `https://postapad.isaack.dev` via static Pages hosting).
  - Updated files per user-visible commit: `apps/web/package.json`, `package-lock.json`, `apps/web/release-notes.json` (top entry with `version`, `date`, `en`, `ko`).
- **Electron Desktop Shell (`@postapad/electron`)**: Tagged as `v<semver>` (published to GitHub Releases for `electron-updater`).
  - Updated files: `apps/electron/package.json`, `package-lock.json`.
- **Core (`@postapad/core`)**: Versioned independently in `packages/core/package.json`.

> **CRITICAL INVARIANT**: GitHub Releases are reserved **exclusively** for Electron shell tags (`v<semver>`). Never create a GitHub Release for `web-v*` or other tags, or `electron-updater` will pick a release missing `latest*.yml` and fail.

## 2. Web Release Manifest & Signing / 웹 매니페스트 및 서명
- Every web build produces `release-manifest.json` containing `app`, `channel`, `version`, `build` (SHA-256 of emitted assets excluding `index.html`), `released`, `commit`, `minShell`, last 10 `notes` (`en`/`ko`), runtime `packages` inventory, and `files[{ path, sha256, size, gz, group? }]`.
- When `WEB_SIGNING_KEY` (ed25519 private key) is configured in CI secrets, `release-manifest.json.sig` (base64 signature over exact manifest bytes) is generated alongside it.
- Electron embeds an array of trusted ed25519 public keys to support zero-downtime key rotation.

## 3. Previous-Release File Retention / 이전 릴리스 파일 보존
- Before publishing a new static web build, `scripts/pages-retain.mjs` fetches the live site's current `release-manifest.json`, downloads files referenced by the previous release that are absent from the new build, verifies their SHA-256 hashes, and merges them into the deployment artifact (always keeping at least the latest 2 releases intact so in-flight differential updates never 404).

## 4. Electron Packaging Notes / Electron 패키징 주의사항
- Build macOS `arm64` + `x64` in a single job to avoid overwriting `latest-mac.yml`.
- Create the GitHub Release in a single final job after all platform matrix jobs succeed.
- If OS code-signing secrets are absent, produce an unsigned build with a clear warning rather than failing CI.
- On Windows Git Bash, prefix local builds with `MSYS_NO_PATHCONV=1 BASE_PATH=/` so Git Bash does not rewrite `/` into a Windows path.
