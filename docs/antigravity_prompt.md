# 새 프로젝트 부트스트랩 Bulk Prompt (PWA + 로컬 저장소 + Electron 데스크톱 + 마크다운 편집기)

> **사용법**: 새 프로젝트를 시작하는 다른 Antigravity 세션에 이 문서 전체를 붙여 넣어 전달하세요.
> 먼저 아래 **「0. 프로젝트 기본 정보」**의 대괄호(`[...]`)와 선택 모듈 체크박스를 채운 뒤 전달하거나, 비워 둔 채로 넘기면 Antigravity가 구현 전에 필요한 항목을 먼저 확인합니다.

---

## Antigravity에게 전달하는 작업 지시

당신은 이제 **PWA 기반 웹 앱 + 로컬 저장소(IndexedDB / OPFS / localStorage) + Electron 데스크톱 앱 + 마크다운 편집기**를 포함한 새 프로그램을 설계하고 구현합니다.

이 프롬프트에는 프로그램의 도메인 본연의 기능 외에, 완성도 있는 로컬-퍼스트(local-first) 웹/데스크톱 앱이 처음부터 갖추어야 할 **기본 개발 인프라·보안·UX·편의 기능과 실전에서 겪은 함정 회피 규칙**이 정리되어 있습니다.

### 작업 진행 원칙
1. **구현 전 확인**: 아래 `0. 프로젝트 기본 정보`에 비어 있는 필수 값(특히 **최종 도메인/경로, 저장소 접두어, `app://` origin 식별자, 핵심 기능 요약, 선택 모듈 채택 여부**)이 있으면 코딩을 시작하기 전에 먼저 사용자에게 질문해 확정하세요. **도메인·경로·저장소 접두어·`app://` origin은 나중에 바꾸면 사용자 데이터가 유실되므로 반드시 첫 커밋 전에 고정**합니다.
2. **단계별 도입**: 맨 아래 `부록 A. 권장 도입 순서`에 따라 1단계(저장소/규율/테스트/i18n/버전)부터 차근차근 구축하고, 각 단계의 검증 기준(단위 테스트, E2E, CSP 0건, 대비 검사, 해시 안정성 등)을 통과시키며 진행하세요.
3. **함정 규칙 준수**: 각 절의 **`주의·함정`** 항목은 이전 프로젝트에서 실제로 발생했던 버그와 사고를 막기 위한 불변 규칙(invariant)입니다. 임의로 생략하거나 우회하지 마세요.
4. **불필요한 중복/과설계 방지**: 순수 로직은 DOM 없는 `packages/core`에 두고, 테마 CSS는 공통 기본값 + 차분 덮어쓰기 구조로, 편집기 설정은 공통 확장 모듈 하나로 처음부터 설계하세요.

---

## 0. 프로젝트 기본 정보 (사용자가 채우거나 Antigravity가 먼저 질문)

- **앱 이름 (표시명)**: `[예: MyApp]`
- **저장소 / 패키지 슬러그 (영구 불변 데이터 식별자)**: `[예: myapp — IndexedDB, localStorage, Cache, BroadcastChannel, app:// origin 접두어로 영구 사용]`
- **배포 도메인 및 `BASE_PATH`**: `[예: https://myapp.example.com 및 BASE_PATH=/]`
- **핵심 도메인 기능 요약**: `[이 프로그램이 하는 본연의 일을 2~5줄로 기술]`
- **기본 UI 언어 및 지원 언어**: `[기본 권장: 브라우저 언어 자동 감지(미지원 시 en), 지원: ko, en (+ 필요 시 ja, zh, de, fr, it, es, pt)]`
- **작성자 / 라이선스 / GitHub 저장소**: `[예: 이름, MIT, owner/repo]`
- **선택 모듈 포함 여부** (`[x]` 포함 / `[ ]` 제외):
  - `[x]` 콘텐츠 주소 기반(SHA-256) 차등 업데이트 + 자동 롤백
  - `[x]` Electron 데스크톱 셸 + 이중 트랙(웹 층/셸) 업데이트 + Window Controls Overlay
  - `[x]` 디버그 정보·입력 추적·개인정보 마스킹·GitHub 이슈 폼 연동
  - `[x]` 멀티 윈도우 패널 분리/붙이기 (`BroadcastChannel` + Web Locks)
  - `[x]` 모바일 / iOS·iPadOS 홈 화면 앱(PWA) 대응
  - `[x]` 사용자 키(BYO-Key) LLM 연동 (작업 큐·인라인 제안·하네스 편집)
  - `[x]` 오프라인 정적 사용자 매뉴얼(`/manual/<lang>/`) + 무흔적 인앱 체험판(튜토리얼)

---

## 1. 저장소 구조, 스펙·문서 뼈대 및 에이전트 개발 규율

### 1.1 모노레포 및 경계 규칙
- 워크스페이스 구성:
  - `packages/core`: DOM/브라우저/Electron에 의존하지 않는 순수 TypeScript(파일 형식 파서·직렬화, 설정 스키마, 업데이트 매니페스트 계산 등). 웹·데스크톱·CLI가 공유.
  - `apps/web`: PWA 웹 앱 (Vite + 가벼운 프레임워크 + CodeMirror 6).
  - `apps/electron`: Electron 데스크톱 셸 (`apps/web`의 동일 빌드를 내장/로드).
- **경계 불변식**: `packages/*`에 웹/Electron 전용 코드를 넣지 않고, `apps/web`에 Electron 직접 의존(`electron` 모듈 import)을 넣지 않습니다(데스크톱 전용 분기는 `platform` 추상화 + `preload` 브리지로만 처리).

### 1.2 에이전트 규칙 파일 (`CLAUDE.md` / `AGENTS.md`) 및 저장소 위생
- 첫 커밋에 에이전트 작업 규칙 문서를 작성합니다:
  - 스펙 위치, 코드 주석/커밋 메시지 언어(영어 권장, 스펙/릴리스 노트는 한·영 병기), 테스트 실행 방법, i18n 추출/검사 절차, 버전 올리기 규칙, 유지보수 문서 링크.
- **개인 자료 보호 (Hard Rule)**:
  - `samples/`를 `.gitignore`에 두고, 특히 `samples/private/`는 개인 자료 전용 구역으로 지정합니다. 에이전트는 명시적 요청 없이 열거나, 복사하거나, 파생 데이터(텍스트·이미지·해시·스냅샷·로그·아티팩트·CI)를 저장소나 외부에 절대 남기지 않습니다.
  - CI 및 자동 테스트는 오직 커밋된 공개 `fixtures/`만 사용합니다.
- **줄바꿈·바이너리**: `.gitattributes`로 모든 텍스트 파일을 LF(`eol=lf`)로 고정하고, 바이너리 fixture는 `binary` 지정. `.gitignore` 규칙이 `fixtures/` 안의 파일을 삼키지 않는지 확인합니다.
- **의존성 규율**:
  - 작은 순수 유틸로 충분하면 새 패키지를 추가하지 않습니다.
  - 의존성 추가/변경 시 이름, 이전→이후 버전, 대상 워크스페이스, 이유를 반드시 보고하고 `npm install`로 lockfile을 동기화해 CI의 `npm ci`가 깨지지 않게 유지합니다.
- **스펙 및 기본 문서 세트**:
  - 스펙 문서는 **트랙 × 단계** 표로 구성하고 각 단계에 선행 조건과 **인수 기준 번호**를 붙입니다. 맨 앞에 **"하지 않음 / 보류(Non-goals)" 목록**과 사유를 명시해 범위 팽창을 막고, 결정 사항마다 이유를 함께 적습니다.
  - 기본 문서: `README.md` + `README.ko.md`, `docs/DESIGN.md`, `docs/RELEASING.md`, `docs/MAINTENANCE.md`(리팩토링 후보 기록), `docs/TODO.md`(도입 보류 도구 백로그).
  - `README` 필수 고정 절: 하는 일, 빠른 시작, 출력 파일 형식 계약, 키보드 단축키, **저장과 데이터 손실 주의**(Safari 7일 미사용 삭제, 사이트 데이터 삭제, 정기 내보내기, PWA↔Electron 저장소 분리), **같은 origin 앱 비격리 안내**, 알려진 한계, 지원 플랫폼 표, UI 언어, 피드백/버그 신고, 저장소 구조, 개발/테스트, 라이선스(MIT + 파일 머리 SPDX).

### 1.3 주의·함정 (실전 사고 방지)
- **Windows Vitest 대소문자 버그**: Windows에서 소문자 드라이브 문자(`c:\...`) cwd로 `vitest`를 실행하면 모듈이 이중 로드되어 실패합니다. cwd 드라이브 문자를 대문자로 정규화하는 런처(`scripts/vitest.mjs`)를 통해 `npm test`를 실행합니다.
- **병렬 세션 / Worktree 사고 방지**:
  - 여러 에이전트 세션이 같은 작업 트리를 공유하면 `git add -A`가 다른 세션의 미완성 변경을 섞고, i18n JSON이 충돌합니다. 세션마다 독립 clone 또는 독립 `npm ci`를 수행한 worktree를 사용합니다.
  - Windows에서 `node_modules` junction이 걸린 worktree에 `git worktree remove --force`를 실행하면 junction을 따라가 메인 트리의 `apps/`·`packages/`가 삭제될 수 있습니다. 반드시 junction/심볼릭 링크를 먼저 개별 해제하고 0개임을 확인한 뒤 삭제합니다.
- **Playwright 서버 재사용 충돌**: Playwright가 기존 `:4173` preview 서버를 재사용할 수 있으므로 테스트 전 stale 프로세스를 정리하거나 전용 포트를 지정합니다.

---

## 2. 버전 관리, 릴리스 노트, 빌드 스탬프 및 정보 창(About / Licenses)

### 2.1 구성 요소별 독립 버전 & 커밋 단위 버전 업
- **사용자에게 보이는 변경**(기능 추가·버그 수정·UI 변경)은 **같은 커밋에서** 영향받은 구성 요소의 버전을 올립니다(0.x 기준: 기능 → minor, 수정/소폭 개선 → patch). 테스트·문서·CI만 바뀐 커밋은 버전을 올리지 않습니다.
- 구성 요소별로 버전을 독립 관리합니다:
  - 웹 앱: `apps/web/package.json`, `package-lock.json` 내 해당 항목, `apps/web/release-notes.json` 최상단 항목(`version`, `date`, 사용자 관점의 `en` + `ko`).
  - Electron 데스크톱 셸: `apps/electron/package.json` + lockfile 항목.
  - (필요 시) CLI/공유 패키지: 각 `package.json` + lockfile 항목.
- 커밋 직전 현재 `main` 버전을 다시 읽어 그 위에서 올리고, 이미 쓰인 버전을 재사용하거나 낮추지 않습니다.

### 2.2 빌드 스탬프, 패키지 인벤토리 & 제3자 고지
- 빌드 시 `<meta name="app-build">` (콘텐츠 해시, `index.html` 제외)와 `<meta name="app-commit">` (`GITHUB_SHA` 또는 `git rev-parse HEAD`)을 HTML과 `release-manifest.json`에 기록합니다.
  - **함정**: `build` 해시는 git 커밋이 아닌 **산출물 콘텐츠 해시**여야 합니다(결과가 같으면 불필요한 업데이트 알림 방지). 번들 JS 코드 내부에는 빌드 시각이나 버전 문자열을 박아 넣지 않습니다(해시 안정성 파괴 원인).
- **런타임 패키지 목록(`scripts/package-inventory.mjs`)**: `package-lock.json`에서 웹 앱 및 Electron 셸이 실제 배포하는 런타임 의존성(전이 의존성 포함, dev/optional 제외)을 정렬된 `name@version` 배열로 추출해 앱 빌드와 매니페스트에 포함합니다 → 업데이트 모달에서 공급망 검토용 **"추가/변경/삭제된 패키지"** 표시.
- **제3자 라이선스 고지(`scripts/third-party-notices.mjs`)**: npm 라이선스뿐 아니라 **npm 도구가 보지 못하는 동봉 정적 자산**(번들 폰트, 아이콘, wasm/디코더 등)까지 합쳐 `THIRD_PARTY_NOTICES.txt`를 생성합니다. Electron 패키징에는 Chromium 라이선스를 포함합니다.

### 2.3 정보 창 (`Help ▸ About`)
- 표시 항목: 앱 브랜드 마크, 제작자, 소속, 웹사이트, 라이선스, 버전(웹 버전 / 데스크톱 셸 버전), 빌드 정보(배포 시각·git 커밋), 사용한 오픈소스 표, `THIRD_PARTY_NOTICES` 링크, 문제 신고/이슈 링크, (선택) GitHub Star 버튼(정보 창을 열 때 + 온라인일 때만 로드).

---

## 3. 보안 기본선 (Web & Electron Security Baseline)

- **엄격한 CSP**:
  - 웹 앱은 `<meta http-equiv="Content-Security-Policy">`로 설정하고(정적 호스팅은 커스텀 헤더 불가), Electron은 응답 헤더로도 동일 정책을 적용합니다.
  - 예외 토큰(`wasm-unsafe-eval`, `blob:`, `data:` 등)은 꼭 필요한 항목만 두고 이유를 주석으로 기록합니다.
  - **E2E 테스트의 모든 시나리오에서 `securitypolicyviolation` 0건을 강제 검사**합니다.
- **제로 외부 요청 원칙**:
  - 외부 분석 도구(analytics), 외부 웹폰트(Google Fonts 등), 외부 CDN 스크립트를 금지합니다. 모든 폰트·아이콘·라이브러리를 앱에 번들합니다.
  - 예외(예: 사용자가 명시적으로 설정한 BYO-Key LLM API, About 창의 온라인 GitHub 배지)는 opt-in으로 명시합니다.
- **XSS 및 네비게이션 탈출 방지**:
  - 사용자 입력·가져온 마크다운/JSON을 `innerHTML`로 절대 주입하지 않습니다. DOM 노드를 직접 생성하거나 안전한 가상 DOM을 사용합니다.
  - 외부에서 읽은 JSON(설정, 매니페스트, 가져온 파일)은 반드시 스키마 검증/정규화 후 사용하며, 잘못된 필드는 기본값으로 폴백합니다.
  - E2E로 가져온 파일 안의 `<script>`가 실행되지 않음과, 문서 내 외부 링크 클릭 시 앱 창이 해당 URL로 이동(네비게이션)하지 않음을 검증합니다.
- **프라이버시 URL 및 프로토콜**:
  - URL로 외부 문서/매개변수를 넘길 때는 쿼리(`?`) 대신 **fragment(`#file=<URL>`)**를 사용해 서버 로그에 남지 않게 합니다. 원격 fetch 전 사용자에게 호스트 확인을 받고, CORS 실패 시 내려받아 끌어다 놓기를 안내합니다.
  - PWA는 HTTPS 또는 `localhost` 전용(`crypto.subtle`, Service Worker 요구)이며 `file://` 직접 열기를 지원하지 않음을 명시합니다.

---

## 4. PWA 셸, 오프라인 동작 및 같은 Origin 공존

### 4.1 매니페스트 및 설치·파일 열기
- 빌드 시 `BASE_PATH`를 반영해 `manifest.webmanifest`를 생성합니다(192px, 512px, 512px-maskable PNG 아이콘 포함).
- `id` 필드를 루트 기준 경로로 **반드시 명시**합니다(생략하면 `start_url` 변경 시 다른 앱으로 취급됨).
- `scope`는 앱 경로(끝 `/` 포함)로 제한하고 `Service-Worker-Allowed`로 넓히지 않습니다.
- `launch_handler: { client_mode: "navigate-new" }`, `file_handlers`(OS "연결 프로그램" 등록), `window.launchQueue` 수신을 구현합니다.
- `navigator.storage.persist()`를 요청해 브라우저의 자동 저장소 정리 위험을 줄입니다.
- **오프라인 상태 UI**: 초기 방문 시 "오프라인 준비 중 n%" 진행 표시, 오프라인 전환 시 상태 배지 표시.

### 4.2 같은 Origin 공존 (매우 중요)
- 같은 도메인/origin의 다른 앱과 충돌하지 않도록 **origin 단위 공유 자원 전부**에 고유 접두어(`<app-slug>:`)를 강제합니다:
  - Cache Storage 이름, IndexedDB 이름, `localStorage` 키, `BroadcastChannel` 이름, `navigator.locks` 이름.
- **주의·함정**:
  - `caches.match()` 전역 검색 금지 → 반드시 `caches.open("<app-slug>-assets")`로 특정 캐시만 조회. 정리 시에도 `caches.keys()` 전체 삭제 금지(자기 접두어만 정리).
  - 저장 용량 표시에 `navigator.storage.estimate()`(origin 전체 합산)를 쓰지 말고, **우리 앱이 저장한 캐시·DB 용량을 직접 합산**해 **"앱 용량"과 "사용자 데이터 용량"을 구분**해 표시합니다.
  - 같은 도메인의 다른 앱이 `/` scope Service Worker를 등록해 navigation fallback을 가로챌 수 있으므로, 가능하면 전용 서브도메인(`app.example.com/`)을 첫 배포부터 확정합니다.
  - GitHub Pages 등 정적 호스팅은 CDN 캐시가 ~10분 남을 수 있으므로, 매니페스트 조회는 `cache: "no-store"` + `?t=<timestamp>`로 요청합니다.

---

## 5. 콘텐츠 주소 기반(SHA-256) 차등 업데이트, 업데이트 모달 & 자동 롤백

> 이 구조는 PWA와 Electron 데스크톱의 웹 층이 **동일한 `release-manifest.json`**을 공유하도록 설계합니다.

### 5.1 매니페스트 및 콘텐츠 주소 캐시
- 빌드 시 `release-manifest.json` 생성: `app, channel, version, build, released, commit?, minShell, notes(최근 10개, en/ko), packages, files[{ path, sha256, size, gz, group? }]`.
- 비밀키(`WEB_SIGNING_KEY`, ed25519)가 있으면 정확한 매니페스트 바이트에 대해 `release-manifest.json.sig`(base64)를 함께 생성합니다.
- **저장 구조**:
  - 파일 본문은 공유 Cache Storage에 **SHA-256 키(`<base>__blob/<sha256>`)로 단 한 번만** 저장합니다.
  - 앱 메타 IndexedDB에 릴리스별 `path → { sha256, size, gz }` 매핑 레코드와 **활성 릴리스 포인터**를 저장합니다.
- **차등 다운로드**: 새 릴리스 중 로컬 캐시에 없는 SHA-256만 스트리밍 다운로드(바이트 단위 진행률, 취소 가능). 각 파일의 SHA-256을 검증하고 불일치 시 해당 파일만 1회 재시도합니다. 중단 후 재시도하면 이미 받은 해시는 건너뛰어 자연스럽게 이어받기가 됩니다.

### 5.2 확인 주기, UI 및 상태 복원 새로고침
- **확인 시점**: 앱 시작 시, 창이 보이는 동안 1시간마다, 창 포커스 시(최소 6시간 간격), `Help ▸ Check for updates…`.
- **무단 업데이트 금지**: 새 버전(더 높은 `version` 또는 같은 `version` + 다른 `build`)이 있으면 **메뉴바 오른쪽 끝(최근 문서 버튼 왼쪽)에 "업데이트" 버튼**(`Alt+U`)을 표시합니다. 사용자가 누르기 전까지 절대 자동 다운로드하거나 강제 새로고침하지 않습니다.
- **업데이트 모달**:
  - 테이블 형태로 현재 버전 → 새 버전, 상태, 현재/업데이트 후/실제 다운로드 용량(압축 용량 포함), 마지막 확인 시각, 지금 확인 버튼, 진행 바, 취소 버튼 표시.
  - 현재 버전과 새 버전 사이에 **건너뛴 모든 버전의 릴리스 노트**를 UI 언어(ko/en)에 맞춰 표시.
  - **npm 패키지 변경 목록**(추가/변경/삭제) 표시.
- **[새로고침] 흐름**: 같은 문서 세션의 모든 창에 알림 → 각 창이 편집 중 데이터를 즉시 flush하고 열린 파일을 OPFS(IndexedDB 폴백)에 임시 보관 → 활성 포인터 전환 → 새로고침 후 **열려 있던 문서·위치·작성 중 내용을 자동 복원**. 다른 문서를 연 별도 창은 강제 새로고침하지 않고 "새 버전 준비됨"만 표시.

### 5.3 자동 롤백, 배포 보존 & 해시 안정성 (필수 함정 방지)
- **15초 자동 롤백**: 새 릴리스가 부팅 후 15초 안에 Service Worker(또는 Electron main)로 `"booted"` 신호를 보내지 않으면 이전 포인터로 자동 롤백하고 이유를 안내합니다.
  - **함정**: `"booted"` 신호는 **앱이 마운트된 직후 즉시** 보냅니다. 큰 파일 복원이 끝날 때까지 기다리면 느린 기기에서 정상 릴리스가 잘못 롤백됩니다.
- **강력 새로고침(Ctrl+Shift+R) 채택**: 사용자가 네트워크에서 최신 릴리스를 직접 열었다면, 백그라운드에서 해당 릴리스를 조용히 받아 활성 포인터로 채택합니다.
- **업데이트 모달은 반드시 메인 번들에 포함 (지연 로드 금지)**: 업데이트 모달이 열리는 시점은 사용자가 구버전을 실행 중일 때이며, 구버전의 lazy chunk는 이미 서버에서 사라졌을 수 있습니다(실제로 클릭 무반응 버그 발생).
- **이전 릴리스 파일 보존 (`scripts/pages-retain.mjs`)**: 정적 배포(GitHub Pages 등)는 사이트 전체를 덮어쓰므로 배포 직전 현재 라이브 사이트의 `release-manifest.json`을 받아 새 빌드에 없는 이전 릴리스 파일을 SHA-256 검증 후 배포 아티팩트에 합칩니다(항상 최신 2개 릴리스 파일 유지).
- **해시 안정성 CI 검사 (`scripts/check-hash-stability.mjs`)**: vendor 청크가 앱 코드를 import하지 않게 분리하고, CI에서 "앱 소스 1줄 변경 전/후" 두 번 빌드해 vendor 청크 해시가 그대로인지 검증합니다.

---

## 6. Electron 데스크톱 셸 & 이중 트랙 업데이트

### 6.1 보안 기본값 & 영구 불변 `app://` 프로토콜
- `BrowserWindow` 설정: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- `preload`는 최소한의 명시적 IPC 메서드(`shellApi` 버전 포함)만 노출합니다.
- `file://` 대신 커스텀 스킴 `app://<app-slug>/<BASE_PATH>`를 `protocol.registerSchemesAsPrivileged`(standard + secure)와 `protocol.handle`로 등록합니다.
  - **함정**: `app://<app-slug>` origin은 **영구 불변**이어야 합니다(바뀌면 IndexedDB 데이터가 사라짐). 나중에 `BASE_PATH`를 바꾸더라도 이전 경로를 받아 주는 `LEGACY_BASE_PATH` 라우팅을 유지합니다.
  - 프로토콜 핸들러의 경로 해석은 순수 함수(`routing.ts`)로 분리해 단위 테스트하며, 경로 정규화로 웹 층 디렉터리 밖 파일 접근(path traversal)을 차단합니다.
  - Electron에서는 Service Worker를 등록하지 않습니다(프로토콜 핸들러가 콘텐츠 주소 해시 매핑을 직접 처리).
  - 문서 내 외부 링크(`target="_blank"` 또는 `will-navigate`)는 차단하고 OS 기본 브라우저(`shell.openExternal`)로 엽니다.

### 6.2 이중 트랙 업데이트 (웹 층 vs 셸)
- **웹 층 (`web-v*`)**: 정적 사이트의 `release-manifest.json` + `.sig`를 main 프로세스가 다운로드.
  - 내장 공개키로 ed25519 서명 검증, 다운그레이드 거부, `manifest.minShell > shellApi`이면 셸 업데이트 먼저 안내.
  - 내려받은 웹 층이 부팅 실패하면 **셸에 동봉된 내장 웹 층으로 자동 폴백**.
  - 공개키 교체(rotation)를 대비해 복수 공개키 배열을 받아 전환 기간 동안 구/신 키를 모두 신뢰합니다.
- **데스크톱 셸 (`v*`)**: `electron-updater` 사용(`autoDownload = false`).
  - 같은 업데이트 모달에 **"웹 층" / "앱(셸)"** 두 행으로 표시합니다.
  - Windows에서 NSIS 설치본 밖(포터블/압축 해제)으로 실행 중이면 자동 업데이터 대신 GitHub Release 페이지 열기로 폴백합니다.
- **릴리스 CI 함정**:
  - **GitHub Releases는 오직 Electron 셸(`v<semver>`) 전용**으로 사용합니다. 웹 태그나 다른 패키지가 GitHub Release를 만들면 `electron-updater`가 `latest*.yml` 없는 릴리스를 집어 실패합니다.
  - macOS arm64 + x64는 한 job에서 묶어 빌드하고(`latest-mac.yml` 충돌 방지), Release 생성은 매트릭스 이후 단일 마지막 job에서 수행합니다.
  - 코드 서명 시크릿이 없으면 실패시키지 말고 미서명 빌드 + 경고를 출력합니다.
  - Windows Git Bash 로컬 빌드 시 `MSYS_NO_PATHCONV=1` 없이는 `BASE_PATH=/`가 Windows 경로로 변조되므로 주의합니다.

### 6.3 데스크톱 전용 편의 기능
- API 키 등 비밀값은 OS 키체인(`safeStorage`)에 저장하고, 설정 JSON 내보내기에서 제외됨을 명확히 안내합니다.
- 셸 메인 프로세스 로그(`userData/logs/shell.log`)를 웹 앱의 디버그 정보에 병합합니다.
- (마크다운 편집기 확장 권장) 열린 로컬 파일 감시(`fs.watch`) 후 외부 변경 시 커서/스크롤 유지 리로드, 파일 옆 사이드카 자동 저장/로드, OS 파일 연결("~로 열기"), 최근 문서 점프 리스트.

---

## 7. Window Controls Overlay & 멀티 윈도우 세션

### 7.1 설치 앱 제목 표시줄 (Window Controls Overlay)
- PWA 매니페스트에 `display_override: ["window-controls-overlay", "standalone"]` 적용.
- `@media (display-mode: window-controls-overlay)`에서 상단 메뉴바를 제목 표시줄로 사용:
  - `min-height: env(titlebar-area-height)`, 좌/우 패딩에 `env(titlebar-area-x)` / `env(titlebar-area-width)` 반영, 바 영역에 `app-region: drag`, 모든 버튼/메뉴/입력 요소에 `app-region: no-drag`.
- 테마 변경 시 `<meta name="theme-color">`를 `--toolbar-bg`와 동기화해 창 버튼 영역 색상을 맞춥니다.
- Electron 및 네이티브 제목 표시줄이 이미 앱 이름/아이콘을 표시하는 환경에서는 메뉴바에서 중복 앱 이름/아이콘을 제거합니다.
- **반복 발생 함정**: 메인 창 외에 **메뉴바가 없는 보조 창(`?view=full`, `?view=ai` 등)을 추가할 때마다** 해당 창의 상단 헤더에도 동일한 WCO 드래그/여백 규칙을 반드시 넣어야 합니다(누락 시 설치 앱에서 창을 드래그할 수 없음). Playwright에서 `display-mode`를 모사할 수 없으므로 CSS 규칙 존재 여부를 테스트로 검증합니다.

### 7.2 멀티 윈도우 패널 분리 (선택 모듈)
- 패널 우상단 `⧉` 버튼으로 새 창 분리, "붙이기"로 메인 창 복귀. 한쪽이 분리되면 남은 패널이 전체 폭(100%)을 차지합니다(CSS 특이성/순서 주의).
- `BroadcastChannel("<app-slug>:session-<sessionId>")` + URL 파라미터로 `sessionId` 전달. 대용량 Blob은 `postMessage`(structured clone)로 전송.
- **생명주기**: 메인 창은 2초마다 `heartbeat`, 종료 시(`pagehide`) `closing` 송신. 분리 창은 `closing` 후 5초간 `heartbeat`가 없으면 스스로 닫히고, 다시 오면 새로고침으로 간주해 재연결.
- **중복 열기 방지**: `navigator.locks.request("<app-slug>:doc-<hash>")`로 같은 문서를 독립 탭 두 곳에서 열면 두 번째 창은 읽기 전용으로 경고.
- **창 간 릴리스 일치**: 팝업은 `?rel=<openerReleaseId>`로 열어 opener와 같은 릴리스를 로드하고(시작 시 주소에서 쿼리 제거), heartbeat로 버전 불일치 감지 시 대상 버전당 최대 1회만 재로드.
- **공유 상태 루프 방지**: 현재 위치/페이지 등 공유 상태에는 변경 출처(`source`) 태그를 붙여 창 간 무한 핑퐁을 막습니다.
- **함정**: `window.open()`은 반드시 클릭 핸들러 안에서 **동기 호출**합니다(`await` 이후 호출하면 팝업 차단). 분리 창이 `launchQueue` 파일 열기를 받으면 메인 창으로 넘깁니다.

---

## 8. 로컬 저장소, 문서 생명주기, 최근 문서 & 출력 파일 계약

### 8.1 저장소 계층 및 인터페이스
- 계층 분리:
  - **문서 데이터 IndexedDB**(`<app-slug>-docs`): 문서 내용 해시(SHA-256) 기반 키. 추후 다중 버전/세션을 확장할 수 있게 복합 키(`(docHash, slotId)`, 현재는 `default`)로 설계.
  - **앱 메타 IndexedDB**(`<app-slug>-app`): 릴리스 매니페스트, 활성 포인터, 최근 문서 메타.
  - **`localStorage`**: 단일 키(`<app-slug>:settings`)에 JSON 객체로 저장. 모든 쓰기는 **read-modify-write**로 미지의 키를 보존.
  - **대용량 바이너리 사본**: OPFS 우선, 미지원 환경은 IndexedDB 폴백.
- 저장소 구현은 추상 인터페이스(`DocumentStore`, `FileSource`) 뒤에 두어 추후 Electron 로컬 파일시스템이나 클라우드 동기화(Dropbox 등)로 교체 가능하게 합니다.
- **저장 전략**: 편집 중 500ms 디바운스 저장 + 문서/섹션 전환, `visibilitychange`, `pagehide` 시 **즉시 동기/긴급 flush**.
- **IndexedDB 버전 업**: `onversionchange` 이벤트를 수신해 구버전 탭의 DB를 닫고 새로고침을 안내합니다.

### 8.2 파일 보관 모드, 최근 문서 & 문서 생명주기
- **보관 모드 설정**: 기기에 사본 보관(기본, 최근 목록에서 즉시 재오픈) / 세션 메모리만 / 경로·핸들만(Electron 경로, Chromium File System Access 핸들, 그 외 파일명만).
- **최근 문서 목록** (메뉴바 우측 끝 버튼 + `File ▸ Recent documents…` + 빈 화면):
  - 문서별 사본 용량 표시, 연결 상태 표시, "사본만 삭제 / 데이터까지 삭제" / 전체 삭제.
  - 다시 파일 선택 시 저장된 파일의 폴더(`startIn` 또는 Electron 경로)에서 시작.
- **열기/닫기/삭제 편의성**:
  - 드래그 앤 드롭 및 파일 선택에서 여러 관련 파일을 한 번에 받아 종류별로 자동 매칭·로드(순서 무관). 이미 열린 창에서 새 문서를 열면 제자리 교체.
  - 삭제 버튼은 클릭 즉시 지우지 않고 **삭제 범위 선택**(예: 현재 섹션 / 전체 / 전체 + 메타 코멘트) + 확인 대화상자를 거칩니다.
  - "내보낸 뒤 수정된 변경 있음(unsaved/unexported)" 상태 표시.

### 8.3 내보내는 마크다운 파일의 계약 (User File Format Contract)
- **고정 포맷 & 언어 독립**: 사용자가 내보내는 마크다운 파일의 구조/헤더/구분자는 **UI 언어와 무관**하게 고정합니다(출력 생성 코드에서 `t()` 사용 금지 — UI 언어를 바꿔도 바이트 단위 동일).
- **자기 기술(self-describing) 헤더**: 대상 파일명, 작성자 목록, 원본 해시 앞부분, 형식 버전(`formatVersion:1` 등)을 첫 메타 영역에 기록.
- **내보내기 이력**: 파일 하단에 누가 언제 내보냈는지 기록(같은 작성자가 같은 날 여러 번 저장하면 1줄로 병합, 다른 작성자가 가져와 편집하면 작성자 목록에 추가).
- **왕복(Round-trip) 보장**: `export(import(file))`가 이력 줄 변경 외에 **바이트 단위로 동일**해야 합니다. 본문에 구분선(`---`), 닫히지 않은 코드 펜스 등 경계 문자열이 포함된 케이스를 단위 테스트하고, 표준 CommonMark 파서(`markdown-it`)로 의도한 AST가 나오는지 검증합니다.
- **가져오기 안전장치**: 원본 해시가 달라도 차단하지 않고 경고 후 **[그대로 가져오기]** 선택지 제공. 기존 데이터와 충돌 시 덮어쓰기/병합/취소 선택지 제시.
- **저장 UX**: 복사(`Ctrl+Shift+E`), 저장(`Ctrl+S`, 대상 파일명 + 사용자 이름 기반 자동 파일명 생성), 가져오기. (필요 시) 출력 포맷을 사용자가 직접 조합하는 블록 빌더/템플릿 + JSON 편집/내보내기.

---

## 9. 설정 스키마, JSON 백업/복원 & 마이그레이션

- **단일 스키마(`settings/schema.ts`)**: 모든 설정 키·기본값·허용 범위·정규화 함수(`normalizeSettings`)를 한 곳에 집중. 알 수 없거나 손상된 값은 안전하게 기본값으로 폴백.
- **레거시 ID 마이그레이션**: 설정 이름/ID를 리팩토링할 때 이전 저장값을 새 ID로 자동 변환하는 매핑 테이블을 유지합니다(화면 UI 텍스트에는 타사 제품명을 쓰지 않고 일반 명칭 사용 — 예: `Professional / Fancy / Minimal`).
- **설정 내보내기 (JSON)**:
  - 모든 설정을 단일 JSON으로 저장하며, 파일에 `appVersion`을 함께 기록.
  - API 키 등 비밀값이 있을 경우 **"API 키 포함" 체크박스(기본 꺼짐)**를 버튼 위에 배치하고 평문 저장 경고를 표시. Electron 데스크톱에서는 키체인 저장 때문에 키가 포함되지 않음을 미리 안내하고 **네이티브 저장 대화상자를 한 번만** 엽니다.
- **설정 가져오기 (JSON)**:
  - 다른 버전에서 내보낸 파일이면 적용 전에 **내보낸 버전 + 필드 차이 목록**을 먼저 보여 줍니다:
    - 파일에만 있는 알 수 없는 필드 → **무시**
    - 현재 버전에만 있는 누락된 필드 → **초기화하지 않고 현재 값 유지**
  - 사용자 확인("그래도 가져오기") 후 교체. 가져온 파일에 API 키가 없으면 기존 로컬 키는 유지.
- **비밀값 입력란 보호**: API 키 `<input>`에 `autocomplete="off"` 등 속성을 적용해 브라우저 비밀번호 관리자의 자동완성·비밀번호 저장 팝업을 차단합니다.

---

## 10. 디자인 시스템, 테마/스타일, 접근성 & 브랜드 파이프라인

### 10.1 시각 방향 및 토큰 설계
- **방향**: 하루 종일 열어 두고 쓰는 전문 작업 도구(어두운 회색 툴바 `.tb`, 차분한 중립 작업 표면, **단일 강조색(accent)**, 4px 그리드 밀도, 그림자보다 1px 경계선 위주).
- **시맨틱 토큰(`tokens.css`)**:
  - 기본 색 스케일 + 시맨틱 역할(`--bg`, `--surface`, `--surface-2`, `--surface-raised`, `--border`, `--border-control`, `--text`, `--text-muted`, `--toolbar-*`, `--accent*`, `--focus`, `--danger*`, `--warn*`, `--success*`, `--z-*`).
  - **구조 함정 방지**: 테마 × UI 스타일 × 고대비마다 변수 블록 전체를 복붙하지 말고, **공통 기본값 1회 정의 + 달라지는 값만 덮어쓰기** 구조로 처음부터 설계합니다.
- **사용자 선택 외관**:
  - 테마: `system | light | dark` (`<html data-theme>`), 툴바 빠른 전환 토글 + 설정 + View 메뉴, 다른 탭과는 `storage` 이벤트로 실시간 동기화.
  - 강조색 프리셋(예: blue, green, purple, orange, rose, gray) + `<html data-accent>`.
  - **독립 고대비 모드**(`<html data-contrast="high">`): 강조색 프리셋을 무시하고 고대비 전용 색과 두꺼운 포커스 링 적용.
  - UI 스타일(예: `professional | fancy | minimal`, `<html data-style>`).
- **초기 깜빡임(FOUC) 완전 제거**:
  - `main.tsx`의 최상단에서 `tokens.css` → `ui.css` → `theme.ts`(동기적으로 `localStorage` 읽어 `<html>` 속성·`--font-scale`·`theme-color` 적용) 순서로 side-effect import.
  - 정적 HTML 스켈레톤은 JS 실행 전에 `@media (prefers-color-scheme: dark)`로 자연스럽게 대응.

### 10.2 폰트, 아이콘, 브랜드 & 자동 대비 검사
- **번들 폰트**: UI 글꼴(예: Pretendard OFL)을 앱에 직접 번들하고 `THIRD_PARTY_NOTICES`에 포함.
- **인라인 SVG 아이콘 + `<IconButton>`**: 모든 아이콘 버튼에 `aria-label`과 툴팁(단축키 포함) 필수. 모호한 액션은 텍스트 병기.
- **단일 로고 소스 파이프라인 (`scripts/generate-icons.mjs`)**: 로고 형상 정의 한 곳(`brand.ts`)에서 앱 내 브랜드 마크, SVG 파비콘, PWA PNG(192/512/maskable), Electron 아이콘을 자동 생성.
- **글자 크기 연동**: `--font-scale` 변경 시 버튼/입력 컨트롤 높이도 함께 커져 글자가 테두리에 닿지 않게 하고, 라벨 텍스트가 단어 중간에서 깨지지 않게 합니다.
- **WCAG 자동 대비 검사 (`scripts/check-contrast.mjs`)**: 실제 빌드 페이지에서 `UI 스타일 × 테마 × 강조색 × 고대비` 전 조합의 텍스트(≥ 4.5:1)와 UI 컨트롤/포커스(≥ 3:1) 대비를 자동 검증합니다. (크기 토큰 등 비색상 변수는 검사에서 제외.)

---

## 11. 레지스트리 기반 메뉴바, 단축키 시스템 & 인터페이스 크기(UI Zoom)

### 11.1 명령 레지스트리 기반 메뉴바
- `File / Edit / View / Go / Help`(+ 도메인 메뉴)를 **단일 명령 레지스트리**로 정의합니다.
- 상단 메뉴바, 키보드 단축키, 툴바 버튼, 우클릭 컨텍스트 메뉴가 모두 **같은 명령 ID**를 실행하며, 명령별 사용 횟수를 집계(디버그 사용 정보용)합니다.
- 공통 UI 프리미티브: 우클릭 컨텍스트 메뉴, 자동 숨김 토스트(오류 토스트 구분), 확인/선택 모달.

### 11.2 단축키 판정 규칙 (IME / 비라틴 / OS 대응 — 필수)
- **단축키 일람표(`?`)**: macOS에서는 `Ctrl` 대신 `⌘` / `⌥` 표기, 맥북 `Fn` 조합 안내 포함.
- **키 판정 규칙**:
  1. 일반 키는 `event.key` 우선(AZERTY, Dvorak 등 배열 존중).
  2. `event.key === "Process"`이거나 라틴 문자가 아닌 경우(한글/CJK IME 활성) `event.code`로 판정.
  3. `Alt` 조합은 macOS에서 특수문자를 생성하므로 항상 `event.code`로 판정.
  4. **IME 조합 중(`event.isComposing`)** 탐색/전환 키가 눌리면 `compositionend`를 기다리고, 300ms 내 도착하지 않으면 `blur → focus`로 조합을 확정한 뒤 실행(글자 유실·중복 방지).
- **금지 단축키(브라우저/OS 충돌)**: `Ctrl+PageUp/Down`(탭 전환), `Ctrl+Shift+Q`(ChromeOS 로그아웃), `Ctrl+Shift+C`(개발자 도구), `Ctrl+G`(다음 찾기), `Alt+↑/↓`(에디터 줄 이동 충돌).
- **패널 간 포커스 이동**: `Ctrl+Alt+←/→`, `Ctrl+Alt+↑/↓`로 키보드만으로 모든 패널 이동.

### 11.3 인터페이스 크기 (UI Zoom)
- `90% ~ 200%` 단계 지원 (`Ctrl/Cmd+=`, `Ctrl/Cmd+-`, `Ctrl/Cmd+0`), `View ▸ Interface size` 메뉴 제공.
- **모든 창에서, 텍스트 입력 중에도** 동작하되, 별도 확대율을 갖는 콘텐츠 뷰(예: 캔버스/문서 뷰어)는 영향을 받지 않도록 분리합니다.

---

## 12. 다국어(i18n) 파이프라인

- 코드 내 모든 사용자 대면 문자열은 `t("domain.key", "English fallback")` 한 패턴만 사용합니다.
- **추출·검사 스크립트 (`scripts/i18n-extract.mjs`)**:
  - 소스에서 키를 추출해 기준 `en.json`을 갱신하고, 다른 언어 JSON의 누락 키·미사용(폐기) 키를 보고합니다.
  - `npm run i18n:check`(`--check`)를 CI에 넣어 번역 누락 시 빌드가 실패하도록 합니다.
- **언어별 지연 로드 청크**: 선택된 언어 JSON만 동적 import하여 초기 번들 크기를 줄입니다.
- **CJK 폰트 스택**: `zh`/`ja` UI에서는 해당 언어의 CJK 시스템 폰트가 폰트 스택 앞에 오도록 분기합니다.
- **이중 언어 경계**: 문서(`README`, `DESIGN`, `RELEASING`), `release-notes.json`, GitHub 이슈 폼은 영·한 병기. 앱 UI 자체는 병기하지 않고 언어 전환으로 표시. 출력 파일 데이터는 `t()` 절대 금지.

---

## 13. CodeMirror 6 기반 마크다운 편집기 UX

### 13.1 핵심 아키텍처 원칙
- **순수 마크다운 원문 유지**: 편집기 내부 문서는 언제나 순수 마크다운 텍스트이며, 서식 보기(Formatted)는 **화면 장식(Decoration)만** 바꿉니다.
  - **ProseMirror 계열 WYSIWYG(TipTap, Milkdown 등) 금지**: 저장 시 마크다운을 재직렬화하면서 사용자가 쓴 공백·구문·들여쓰기를 변형해 왕복 보장을 깨뜨립니다.
- **에디터 인터페이스 추상화**: 값 읽기/쓰기, 커서/선택, 실행 취소 가능한 삽입, 포커스, IME 조합 상태를 인터페이스 뒤에 숨겨 `<textarea>` 폴백과 CodeMirror 6가 동일한 서식 명령 결과를 내도록 합니다.
- **공통 확장 모듈**: 앱 안에 편집기가 둘 이상(예: 메인 편집기 + 상단 요약 편집기 + 전체 보기)이라면 CodeMirror 공통 설정/확장을 처음부터 한 모듈로 공유합니다.
- CodeMirror 관련 패키지는 별도 **vendor 청크**로 분리합니다(해시 안정성 및 지연 실행).

### 13.2 편집 편의 기능
- **`Markdown | Formatted` 전환 스위치** (기본값 Markdown):
  - Formatted(라이브 미리보기) 모드에서는 **커서가 들어간 요소만** 마크다운 기호(`**`, `_`, `` ` `` 등)를 드러내고, 커서가 벗어나면 숨깁니다.
- **서식 툴바 + 단축키 + 편집 메뉴 일원화** (툴바는 숨길 수 있고 모바일에서도 노출):
  - 굵게(`Mod+B`), 기울임(`Mod+I`), 인라인 코드(`Mod+E`), 취소선(`Mod+Shift+X`), 글머리 목록(`Mod+Shift+8`), 번호 목록(`Mod+Shift+7`), 체크리스트(`Mod+Shift+9`), 체크 토글(`Mod+Enter`), 인용 블록(`Mod+Shift+.`).
  - **서식 명령 규칙**: 모두 **토글**(이미 감싸져 있으면 벗기기). 빈 커서가 단어 안이면 그 단어에 적용, 아니면 기호 쌍 삽입 후 커서를 가운데 배치. 여러 줄 선택 시 줄마다 적용. 코드 펜스 줄은 건드리지 않음. **명령 1회 = 실행 취소(Undo) 1회**.
- **목록 & 체크리스트**:
  - `-`, `*`, `+`, `1.`, `1)`, `- [ ]`에서 `Enter` 시 자동 이어쓰기(번호 +1 및 뒤 항목 자동 재번호, 체크박스는 빈 체크박스로). 빈 항목에서 `Enter` 시 목록 종료. `Shift+Enter`와 IME 조합 중 `Enter`는 일반 줄바꿈.
  - 체크리스트는 Formatted 모드에서 클릭 가능한 실제 체크박스로 렌더링.
- **들여쓰기 & 접근성**:
  - `Tab` / `Shift+Tab`으로 2칸 또는 4칸 들여쓰기/내어쓰기(설정에서 "Tab은 포커스 이동"도 선택 가능).
  - **`Esc` 후 `Tab`은 어떤 설정에서도 항상 편집기 밖으로 포커스를 탈출**(키보드 접근성 필수).
- **인용·코드 블록·태그 칩**:
  - `>` / `|` 시작 줄 인용 스타일 렌더링, 펜스/들여쓰기 코드 블록을 코드 뷰로 렌더링.
  - `[Tag]` 형태의 대괄호 태그를 색상 칩(또는 색 글자)으로 렌더링(저장 파일은 순수 `[Tag]` 텍스트 유지). 설정에서 태그 이름·색상·모양 편집 및 사용자 태그 추가, 툴바 버튼 및 `Ctrl/Alt+1–9` 단축 삽입 지원.
- **레이아웃 편의**:
  - 읽기 전용 **전체 보기(Full view)**: 모달 / 편집기 옆 분할 / 별도 창 3가지 모드.
  - 필요 시 편집기 위·아래 분할(드래그 리사이저, 비율 저장) 및 편집기 `placeholder`로 간단한 사용법 안내.

### 13.3 CodeMirror 6 실전 함정
- **블록 위젯에 세로 `margin` 금지**: 블록 위젯에 `margin-top/bottom`을 쓰면 `↑`/`↓` 방향키가 여러 줄을 건너뛰고 클릭 커서 위치가 어긋납니다 → 반드시 **`padding`**을 사용합니다.
- **멀티라인 장식/블록 위젯은 `StateField`로**: `ViewPlugin`에서는 멀티라인 replace/block decoration이 허용되지 않습니다.
- **IME 보호**: `view.composing` 중에는 장식 갱신을 보류해 한글/CJK 조합 깨짐을 방지합니다.
- **DOM 안전**: 장식 위젯을 만들 때 절대 `innerHTML`을 쓰지 않고 `document.createElement` + `textContent`로 구성합니다.

---

## 14. 첫 화면, 온보딩, 오프라인 매뉴얼 & 인앱 체험판

### 14.1 첫 화면 및 온보딩
- 문서가 열려 있지 않을 때도 작업 레이아웃(분할 셸)을 그대로 보여 주고, 주 패널에 파일 열기/드래그 앤 드롭 영역 + 최근 문서 목록을 배치합니다.
- **첫 실행 안내**: 3단계 요약 카드(열기 → 핵심 작업 → 복사/저장) + `?` 단축키 힌트 + iOS면 홈 화면 추가 안내. **열기 버튼을 가리는 차단형 모달이 아닌 비모달 카드**로 표시하고, 닫은 뒤 `Help` 메뉴에서 다시 열 수 있게 합니다.
- **사용자 이름**: 첫 실행에 한 번 묻되 건너뛰기 가능. 입력하면 출력 헤더·파일명에 반영하고, 비워 두면 해당 칸이 깔끔하게 생략됩니다.
- 앱 화면에 **"데이터는 이 기기 밖으로 나가지 않습니다"**를 한 줄로 명시합니다.
- **인수 기준**: 처음 방문한 사용자가 별도 설명 없이 URL만으로 핵심 흐름(열기 → 작성 → 저장)을 완수할 수 있어야 합니다.

### 14.2 오프라인 정적 매뉴얼 + 무흔적 인앱 체험판 (선택 모듈)
- **단일 토픽 ID 레지스트리(`manual/topics.ts`)**: 매뉴얼 페이지 앵커와 인앱 튜토리얼 스텝이 같은 토픽 ID를 공유하며, 단위 테스트로 모든 언어에서 깨진 링크 0건을 검증.
- **정적 HTML 오프라인 매뉴얼 (`/manual/<lang>/`)**:
  - `apps/web/manual/<lang>/*.md`를 빌드 시 **순수 HTML + CSS 1개(JS 0줄)**로 렌더링(CSP 안전, 앱 `tokens.css`와 번들 폰트 재사용).
  - 영문 원본 해시를 번역본 front matter에 기록해 `npm run manual:check`로 누락 페이지·앵커 불일치(에러)와 번역 노후화(경고)를 점검.
  - `release-manifest.json`에 `group: "manual:<lang>"`로 묶어 PWA는 현재 언어 + 영어만 프리캐시(언어 전환 시 백그라운드 추가 다운로드), Electron은 전체 언어 포함.
  - Service Worker와 Electron 라우팅이 `/manual/…` 경로를 앱 `index.html` fallback이 아닌 해당 정적 HTML로 서빙하도록 분기.
- **인앱 튜토리얼**: 번들 샘플 문서로 실제 앱 안에서 단계별 체험을 진행하되, 체험 중 작성한 내용은 **사용자 저장소에 절대 흔적을 남기지 않고 종료 시 폐기**.

---

## 15. 디버그 정보, 입력 추적, 개인정보 가리기 & 문제 신고

### 15.1 디버그 정보 & 녹화형 로그 (`Help ▸ Debug information`)
- **사용 정보 JSON**: 앱 종류(web/pwa/electron), 웹/셸 버전, 빌드/커밋, 브라우저/OS/뷰포트, 설정 스냅샷(API 키 제외), 메뉴 명령 사용 횟수.
- **로그 녹화 (기본 꺼짐)**:
  - `Help ▸ Debug information` 또는 `Help ▸ Record debug log`에서 시작/중지.
  - 레벨: `errors` / `warnings` / `info` / `verbose`. **녹화 중에는 레벨 변경 비활성화**(1 녹화 = 1 레벨). 설정은 모든 창·새로고침·Electron 셸 로그와 공유.
  - 최신 5,000건 링 버퍼 저장.
  - `info`: 환경·설정 스냅샷, 실행된 명령, 대화상자와 선택 버튼, 설정 변경, 문서 열기/닫기, 창 이벤트, 업데이트, 내보내기/가져오기, AI 작업 메타(모델/시간/토큰).
  - `verbose`: 재현 가능한 입력 추적(클릭 대상, 포커스, 키 조합, 스크롤, 확대, 리사이즈, 드래그 앤 드롭).
  - **프라이버시 절대 규칙**: 사용자가 입력한 텍스트, 문서 본문, 파일명, API 키는 **절대 기록하지 않습니다**(입력 길이 등 메타만 기록).
- 복사 / 파일 저장 버튼 제공. 어떤 정보도 자동 전송하지 않음.

### 15.2 개인정보 자동 가리기 (PII Scrubbing / Masking)
- 디버그 정보와 로그에서 다음 항목을 자동 탐지해 일관된 자리표시자(`<user-1>`, `<file-1>.md`, `<email-1>`, `<host-1>`, `<ip-1>`, `<url-1>`)로 치환합니다:
  - 경로 내 OS 사용자 이름, 파일명, 이메일/IP 주소, 서버 호스트명, URL, 외부 API 오류 본문, 시스템/문서 폰트명.
- 탐지된 항목과 치환값을 목록으로 보여 주고, 사용자가 개별 항목 또는 그룹 단위로 가리기를 해제할 수 있게 합니다. 미리보기·복사·파일 저장 모두 가린 텍스트를 사용합니다.

### 15.3 GitHub 이슈 폼 연동 (`Help ▸ Report a problem…`)
- `.github/ISSUE_TEMPLATE/`에 버그 신고 / 기능 요청 폼 작성(영·한 병기, "GitHub 이슈는 공개됨" 경고, 필수 입력칸 최소화).
- 앱의 `Help ▸ Report a problem…`은 **환경 JSON(앱 종류, 버전, 브라우저, OS — 문서/노트 내용 없음)이 미리 채워진 URL**로 이슈 폼을 엽니다.

### 15.4 주의·함정
- **로그 캡처 모듈은 `main.tsx` 최상단에서 가장 먼저 side-effect import**하여 다른 모듈 초기화 중 발생하는 오류까지 포착합니다.
- **반응형 상태(signal) 무한 루프 주의**: `effect` 안에서 로그를 남길 때 로그 모듈이 reactive signal을 구독하면 상태 변경마다 로그가 수백 번 중복 폭발합니다 → 로그 모듈 내부에서는 반드시 **`peek()`(비구독 읽기)**을 사용합니다.
- 페이지 언로드/이동으로 취소된 비동기 로드는 오류로 보고하지 않습니다.

---

## 16. 모바일 / iOS·iPadOS 홈 화면 앱(PWA) 대응 (선택 모듈)

- **기기 판정**: User-Agent 문자열에 의존하지 않고 **화면 폭 + `pointer: coarse`**로 판정합니다.
- **모바일 기능 범위 원칙**: 화면이 좁아 일부 UI 기능을 숨기더라도, **데스크톱에서 만든 문서 데이터를 모바일에서 열어 수정·저장할 때 숨긴 기능의 데이터가 바이트 손실 없이 그대로 보존**되어야 합니다. 숨긴 기능은 메뉴에서 빼고 설정에 "모바일 미지원" 표시.
- **iOS 실제 발생 함정 목록 (전부 선제 적용)**:
  1. `viewport-fit=cover` + 모든 메뉴·배지·토스트·대화상자에 `env(safe-area-inset-*)` 여백 적용(홈 인디케이터·둥근 모서리 회피).
  2. `<meta name="apple-mobile-web-app-status-bar-style" content="black">` (불투명 사용 — `black-translucent` 회피) 및 모든 UI 스타일에서 상단 메뉴바를 불투명하게 유지.
  3. 화면 최상단에 보이지 않는 고정 컬러 띠(`.ios-top-edge-band`)를 두어 iOS가 메뉴바를 임의로 블러 처리하지 못하게 차단.
  4. 하단 시트(Bottom Sheet): 드래그 끈적임 방지, 반쯤 열린 시트 위 틈/띠 제거, 모달이 시트 뒤에 숨지 않도록 z-index 계층화.
  5. 더블탭 확대 비활성화(`touch-action`), iPad 상단 바가 상태 표시줄을 침범하지 않게 여백 확보.
  6. **파일 선택 `<input type="file">`**: 선택 후 DOM에서 제거하지 말고 문서에 유지해야 iOS에서 두 번째 파일 선택이 동작합니다.
  7. 저장은 iOS에서 Web Share API(`navigator.share`) 우선, 미지원 시 파일 다운로드.
  8. 설치 게이트: Safari는 홈 화면에 추가하지 않은 사이트 데이터를 7일 미사용 시 삭제할 수 있으므로 첫 실행에 설치 안내 제공.
  9. Playwright WebKit은 실기기 iOS를 완벽히 대체하지 못하므로 `docs/manual-test-ios.md` 실기기 수동 테스트 체크리스트를 유지합니다.

---

## 17. 사용자 키(BYO-Key) LLM 연동 UX 패턴 (선택 모듈)

- **공급자 추상화**: Claude + OpenAI 호환(로컬 Ollama/LM Studio 포함). 작업 종류마다 공급자·모델을 개별 지정 가능("기본 AI 없음"이면 실행 시 선택).
- **명시적 Opt-in & 사용자 통제**:
  - AI를 설정하고 켜기 전까지 우클릭 메뉴·선택 툴바 등에 AI UI를 노출하지 않습니다.
  - 백그라운드 작업 큐 + AI 패널(편집기 아래 / 우측 사이드바 / 별도 창 전용 선택 가능).
  - 결과는 편집기 내 1줄 제안으로 표시하며 `Alt+Enter` 수락 / `Esc` 거절. **사용자의 명시적 승인 없이 AI 출력이 문서에 자동 삽입되지 않습니다**.
  - 모델 추론 과정(reasoning/thinking)은 접힘(collapsed) 상태로 표시.
- **투명성(하네스 편집)**: 시스템 프롬프트·도구 설명·예산을 사용자가 설정에서 직접 열람·수정(변경된 필드만 저장, 필드별 Reset)하고, 실제로 "무엇을 전송했는지" 확인할 수 있게 합니다.
- **데스크톱 프록시**: Electron에서는 API 키를 OS 키체인에 보관하고 main 프로세스가 요청을 중계(CORS 우회 + 렌더러에 키 미노출).

---

## 18. 테스트 하네스 & CI 파이프라인

### 18.1 테스트 계층
- **단위 테스트 (Vitest)**: DOM 없는 순수 모듈 전부(파일 형식 왕복, 설정 병합/마이그레이션, 메뉴 레지스트리, 세션 프로토콜, 업데이트 계산, 개인정보 마스킹, 서식 명령/들여쓰기, UI 스케일, 토큰 일관성, Electron `app://` 라우팅 등). `scripts/vitest.mjs` 경유 실행.
- **웹 E2E (Playwright Chromium + WebKit)**:
  - `npm run build` 후 preview 서버 대상으로 실행.
  - 모든 테스트에서 **CSP 위반 0건** 및 **예상치 못한 콘솔/페이지 에러 0건** 어설션.
  - 업데이트 E2E: 라우트 인터셉션으로 새 릴리스 시뮬레이션(업데이트 버튼, 모달 용량/패키지 diff, 다운로드, 중단/재개, 연속 업데이트 정리, 15초 부팅 실패 롤백, 멀티 윈도우 동기화).
- **DEV 전용 테스트 훅**: `import.meta.env.DEV` 블록 안에서만 `window.__<app>Test`를 노출해 E2E가 내부 상태를 안정적으로 제어. 프로덕션 빌드에는 트리셰이킹으로 완전 제거.
- **Electron E2E (`e2e-electron/`)**: 내장 웹 층에서 파생한 가짜 웹 릴리스를 테스트 중 생성한 일회용 ed25519 키로 서명해 로컬 HTTP 서버로 제공 → 실제 Electron 앱의 서명 검증·차등 업데이트·롤백·외부 링크 차단을 종단간 검증.
- **고정 Fixture & 스냅샷**: 대표 입력 파일(한글/영문/경계 케이스 등)을 `fixtures/`에 고정하고 기대 스냅샷을 유지. 핵심 파서/렌더러 의존성 업그레이드 시 스냅샷 통과 필수.

### 18.2 루트 스크립트 및 CI 순서
- 루트 `package.json` 표준 스크립트: `dev`, `build`, `preview`, `test`, `test:watch`, `e2e`, `e2e:electron`, `typecheck`(= `lint`), `i18n:check`, `build:electron`.
- **CI 실행 순서 (`.github/workflows/ci.yml`)**:
  1. `concurrency: cancel-in-progress`, 최소 권한 `permissions: { contents: read }`
  2. `npm ci`
  3. `npm run typecheck` + `npm run i18n:check`
  4. `npm test` (단위 테스트)
  5. `npm run build`
  6. `node scripts/check-hash-stability.mjs`
  7. Playwright 브라우저 설치(**네트워크 일시 오류 대비 1회 재시도**)
  8. `npm run e2e` + `node scripts/check-contrast.mjs` (CI에서 `github` reporter 사용)
  9. 실패 시 Playwright 리포트/trace artifact 업로드(7일 보관)
- **추가 품질 도구 백로그 (`docs/TODO.md`에 기록 후 필요 시 도입)**:
  - `lefthook`/`husky` pre-commit 훅(`samples/` 커밋 차단, 사용자 변경 시 버전 미상승 경고, `i18n:check`)
  - `dependency-cruiser`(패키지 경계 및 순환 참조 검사), `knip`(미사용 파일/export/의존성), `jscpd`(중복 코드), `size-limit`(번들 크기 감시), `@axe-core/playwright`(접근성 자동 감사), Playwright 시각 회귀(`toHaveScreenshot`), `OSV-Scanner`/Dependabot.

---

## 부록 A. 권장 도입 순서 (Antigravity 실행 로드맵)

나중에 끼워 넣으면 리팩토링 비용이 큰 기반 요소부터 순서대로 구축하세요:

1. **Phase 0 (첫 커밋 — 기반 규율)**: 모노레포 뼈대, `CLAUDE.md`/`AGENTS.md`, `.gitattributes`/`.gitignore`(`samples/private/` 격리), `LICENSE`, 스펙/문서 뼈대, `scripts/vitest.mjs`, `i18n-extract.mjs`, 버전 관리 규칙, CI 기본 워크플로.
2. **Phase 1 (정체성·저장·보안 확정)**: 최종 도메인·`BASE_PATH`·저장소 접두어 확정, `manifest.webmanifest` + Service Worker 뼈대, 보안 기본선(CSP + 0건 E2E), 로컬 저장소 인터페이스(IndexedDB/OPFS/localStorage + 디바운스/flush), 출력 마크다운 파일 계약(`packages/core` 왕복 테스트).
3. **Phase 2 (핵심 셸 & 편집기 UX)**: 디자인 토큰/테마/고대비/스타일/번들 폰트/아이콘 파이프라인 + 대비 검사, 명령 레지스트리 기반 메뉴바/단축키(IME 규칙)/UI Zoom, CodeMirror 6 마크다운 편집기(Formatted, 툴바, 목록/체크리스트, 태그 칩, 전체 보기), 첫 화면·온보딩·최근 문서.
4. **Phase 3 (업데이트 & 데스크톱 셸)**: 콘텐츠 주소 기반(SHA-256) 차등 업데이트 + 메인 번들 업데이트 모달 + 자동 롤백 + `pages-retain` + 해시 안정성 CI → Electron 셸(`app://`, 서명 검증 웹 층 업데이트, `electron-updater`, 릴리스 워크플로, Electron E2E) + Window Controls Overlay(모든 창).
5. **Phase 4 (운영·신뢰성 편의 기능)**: 설정 JSON 백업/복원(버전 차이 비교, 비밀값 보호), About 창 + `THIRD_PARTY_NOTICES` + 패키지 인벤토리, 디버그 정보·녹화형 로그·입력 추적·개인정보 자동 마스킹·GitHub 이슈 폼 연동.
6. **Phase 5 (선택 모듈)**: 멀티 윈도우 패널 분리(`BroadcastChannel` + Web Locks), 모바일/iOS PWA 대응 + 수동 체크리스트, BYO-Key LLM 연동, 오프라인 정적 매뉴얼 + 무흔적 인앱 튜토리얼.
