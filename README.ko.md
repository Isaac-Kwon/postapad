# Postapad

> **English documentation**: [README.md](README.md)

**로컬 우선(Local-first)** 크로스플랫폼 마크다운 메모 및 포스트잇 보드 애플리케이션(PWA + Electron 데스크톱 셸)입니다. 배포 주소는 **https://postapad.isaack.dev**입니다.

메모는 사용자의 기기에만 저장되며, 필수 클라우드 계정·외부 분석 도구·기본 외부 네트워크 요청이 없습니다.

## 주요 기능
- **3모드 마크다운 편집기**: 일반 텍스트(CodeMirror 6), 세미 WYSIWYG / Formatted(CodeMirror 6 라이브 장식, 원문 바이트 100% 왕복 보장), 완전 WYSIWYG(지연 로드 ProseMirror, 저장 시 표준 마크다운 직렬화).
- **포스트잇 보드 & 멀티 윈도우**: 왼쪽 사이드바(생성일/수정일 정렬, 검색, 토픽 분류, 메모 그룹)에서 관리하거나 포스트잇 보드에 자유롭게 펼쳐 놓을 수 있습니다. 개별 메모를 별도 창으로 분리할 수 있으며, Electron 데스크톱에서는 항상 위(Always on Top)와 커서 근처로 모든 창 모으기를 지원합니다.
- **라벨링, 체크박스 & 메모 연계**: `[중요]`/`[긴급]` 같은 라벨을 단축키로 입력하고 해결 시 삭제 대신 취소선으로 표시합니다. 전체 메모의 라벨과 체크박스를 한곳에 모아 보고, 메모 인용(Quote) 및 관계 네트워크로 연결할 수 있습니다.
- **파일/링크 첨부 & 오프라인 공유**: 텍스트 파일 임베드·인라인 편집, 일반 파일(PDF 등) 첨부 후 더블클릭 별도 뷰어, `.md`/`.zip`/암호화 공유/연속 QR 코드 송수신을 지원합니다.
- **메타데이터 형식 선택 가능**: 메모 메타데이터를 **YAML Frontmatter** 또는 **Sidecar JSON**(`.meta.json`) 중 선택해 저장/내보내기할 수 있으며 가져오기 시 자동 감지합니다.
- **선택적(Opt-in) 데스크톱 및 고급 확장**: Electron 로컬 디렉토리 동기화(Dropbox/iCloud/Syncthing), BYO-Key LLM 하네스/스킬, MCP RAG 서버, Beamer 슬라이드 내보내기, 링크 메타 미리보기, 오픈소스 시그널링 릴레이, 토글 가능한 고양이 컴패니언.

## 빠른 시작
- **웹 / PWA**: HTTPS 환경에서 `https://postapad.isaack.dev`에 접속하거나 PWA / iOS 홈 화면 앱으로 설치해 사용합니다. `file://` 직접 열기는 지원하지 않습니다(`crypto.subtle` 및 Service Worker는 보안 origin 필요).
- **로컬 개발**:
  ```bash
  npm ci
  npm run dev
  ```

## 출력 파일 형식 계약
- 내보내는 마크다운 및 메타데이터 파일 형식은 **UI 언어와 완전히 무관**합니다(파일 직렬화 코드에서 `t()` 호출 금지).
- 선택 가능한 2가지 메타데이터 모드:
  1. `frontmatter` (기본): 자기 기술 YAML frontmatter(`id`, `title`, `created`, `updated`, `topics`, `group`, `color`, `shape`, `formatVersion`, 선택적 `sourceFile`·`authors`) + UTF-8 LF 마크다운 본문.
  2. `sidecar`: 순수 UTF-8 LF `.md` 본문 + 같은 경로의 `<파일명>.meta.json`.
- 일반 텍스트와 세미 WYSIWYG 모드에서는 `export(import(file))`가 타임스탬프/내보내기 이력 줄 외에 **바이트 단위로 동일**합니다. 완전 WYSIWYG 모드에서 편집하면 표준 CommonMark로 정규화해 저장합니다.

## 키보드 단축키
- `?` — 단축키 일람표 열기(macOS에서는 `⌘`/`⌥` 표기).
- `Mod+S` — 현재 메모 저장/내보내기.
- `Mod+B` / `Mod+I` / `Mod+E` / `Mod+Shift+X` — 굵게 / 기울임 / 인라인 코드 / 취소선.
- `Mod+Shift+8` / `Mod+Shift+7` / `Mod+Shift+9` / `Mod+Enter` — 글머리 목록 / 번호 목록 / 체크리스트 / 체크 토글.
- `Alt+U` — 새 버전이 있을 때 업데이트 창 열기.
- `Mod+=` / `Mod+-` / `Mod+0` — 인터페이스 크기 조절(90%–200%).
- `Ctrl+Alt+방향키` — 패널 간 포커스 이동, `Esc` 후 `Tab`은 항상 편집기 밖으로 포커스 탈출.

## 저장과 데이터 손실 주의
- **기기 로컬 저장소만 사용**: 웹/PWA 버전은 브라우저의 IndexedDB/OPFS 및 `localStorage`(`postapad:*`)에 저장합니다. 브라우저 사이트 데이터를 삭제하거나 브라우저를 제거하면 메모가 사라집니다.
- **Safari / iOS 7일 미사용 삭제 주의**: 홈 화면에 추가하지 않은 웹 사이트 데이터는 Safari에서 7일 미사용 시 자동 정리될 수 있습니다. 반드시 홈 화면에 추가하고 정기 백업을 권장합니다.
- **정기 내보내기**: 메모(`.zip`/`.md`)와 설정(`.json`)을 주기적으로 내보내 보관하세요.
- **PWA ↔ Electron 저장소 분리**: 웹 PWA(`https://postapad.isaack.dev`)와 Electron 데스크톱 앱(`app://postapad`)은 브라우저 저장소를 공유하지 않습니다. 내보내기/가져오기 또는 Electron 로컬 디렉토리 모드를 사용하세요.

## 같은 Origin 앱 비격리 안내
Postapad는 전용 서브도메인(`https://postapad.isaack.dev`)에서 배포되며 모든 저장소 키·IndexedDB·Cache Storage·`BroadcastChannel`·Web Locks에 `postapad` 접두어를 강제합니다. 다른 웹 앱과 같은 origin에 셀프 호스팅할 경우 브라우저가 같은 origin의 저장소와 Service Worker를 격리하지 않는다는 점에 유의하세요.

## 알려진 한계
- 웹/PWA 환경에서는 OS 수준의 항상 위(Always on Top), 전역 커서 좌표 기반 창 모으기, 로컬 CLI(`agy -p` / stdio MCP) 실행, CORS가 막힌 외부 URL OpenGraph 직접 파싱을 수행할 수 없으며 Electron 데스크톱 셸에서 제공합니다.
- 완전 WYSIWYG 모드 저장 시 마크다운 원문 공백/문법이 정규화됩니다. 원문 바이트 보존이 중요하면 일반 텍스트 또는 세미 WYSIWYG 모드를 사용하세요.

## 지원 플랫폼

| 플랫폼 | 런타임 | 상태 |
| --- | --- | --- |
| Windows / macOS / Linux | Chromium / Firefox / Safari PWA | Phase 1–2 (우선 출시) |
| iOS / iPadOS / Android | 홈 화면 앱(PWA) | Phase 2 (모바일 대응) |
| Windows / macOS / Linux | Electron 데스크톱 셸 (`app://postapad`) | Phase 3 |

## UI 언어
- 브라우저 언어 자동 감지(미지원 시 `en`).
- 현재 지원: **한국어 (`ko`)**, **English (`en`)**.

## 피드백 및 버그 신고
버그 신고나 기능 제안은 [GitHub Issues](https://github.com/Isaac-Kwon/postapad/issues)에 등록해 주세요. GitHub 이슈는 공개되므로 로그를 첨부하기 전에 앱 내 **도움말 ▸ 디버그 정보**의 개인정보 자동 가리기 기능을 사용해 주세요.

## 저장소 구조
- `packages/core` — DOM/Electron 의존성 없는 순수 TypeScript(메모 스키마, 직렬화/파서, 설정 스키마, 업데이트 계산).
- `apps/web` — Preact + `@preact/signals` + Vite + CodeMirror 6 + 지연 로드 ProseMirror PWA.
- `apps/electron` — 동일한 `@postapad/web` 빌드를 구동하는 Electron 데스크톱 셸.
- `fixtures/` — Vitest 및 Playwright 자동 테스트용 공개 fixture.
- `scripts/` — 테스트 런처, i18n 추출/검사, 해시 안정성 검사, 패키지 인벤토리, 제3자 고지 생성 스크립트.
- `docs/` — [SPEC.md](docs/SPEC.md), [DESIGN.md](docs/DESIGN.md), [RELEASING.md](docs/RELEASING.md), [MAINTENANCE.md](docs/MAINTENANCE.md), [TODO.md](docs/TODO.md).

## 개발 및 테스트
```bash
npm ci
npm run typecheck
npm run i18n:check
npm test
npm run build
npm run check:hash-stability
```

## 라이선스
[MIT License](LICENSE) — 모든 소스 파일 상단에 `SPDX-License-Identifier: MIT` 헤더를 포함합니다.
