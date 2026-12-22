# 핏루트 frontend

Vue 3 + TypeScript + Tailwind CSS 4 + Vite + Pinia + Vue Router. Composition API(`<script setup lang="ts">`).
HTTP 는 axios, 클래스 조합은 `clsx` + `tailwind-merge`(`utils/cn.ts`). 디자인 값은 `--ds-*` 토큰을 Tailwind 이름으로 붙여 쓴다.

## 실행

```sh
npm install
npm run dev        # http://localhost:5173 (/api 는 http://localhost:8080 으로 프록시)
npm run type-check # vue-tsc
npm run lint       # oxlint + eslint
npm run build      # type-check + vite build
```

단위 테스트는 `tests/*.test.mjs` (Node 내장 러너: `npm test`). 화면 테스트는 `e2e/*.spec.ts` (Playwright: 처음 한 번 `npx playwright install chromium`, 이후 `npm run test:e2e`). 브라우저를 따로 받지 않고 PC 에 깔린 Chrome 으로 돌리려면 `PW_CHANNEL=chrome npm run test:e2e`. 작업 중에는 바꾼 화면만 `npx playwright test 파일이름 --project=desktop`으로 돌리면 빠르다. 동시 실행 수는 PC 에 맞춰 최대 6개이고 `--workers=2`처럼 줄일 수 있다. 전체를 돌릴 때는 다른 무거운 테스트를 함께 돌리지 않는다. PR 에서는 그 PR 이 더하거나 고친 화면 테스트만 돈다. 전체는 GitHub Actions 의 E2E (Playwright) → Run workflow 로 돌린다.

### 백엔드 없이 실행 (mock 모드)

`/api` 요청을 `src/api/mock/` 의 가짜 응답으로 처리한다. 화면별 가짜 응답이 있고(로그인, AI 작업, 경험·공고·일정·팀·공유 등), 없는 요청은 404 오류를 돌려준다.

```sh
VITE_USE_MOCK=true npm run dev     # macOS · Linux · Git Bash
```

PowerShell 은 `$env:VITE_USE_MOCK='true'; npm run dev`.
매번 쓰려면 `.env.local`(git 에 올라가지 않는다)에 `VITE_USE_MOCK=true` 를 적는다. `.env.example` 참고.

- 로그인: 아이디·비밀번호 아무거나. 아이디가 `admin` 이면 운영자(ADMIN), 그 밖에는 일반 회원(USER).
- 로그인 상태는 브라우저 탭(sessionStorage)에 남는다.
- 경험 기록: 샘플 5건이 메모리에 있다. 작성·수정·삭제가 되고, 새로고침하면 처음 상태로 돌아간다.
- AI 작업: 요청하면 약 4초 뒤 완료된다. 요청 본문에 `fail: true` 를 넣으면 실패하고, 다시 시도하면 성공한다.

## 폴더 구조

```
src/
  api/          http.ts (axios, CSRF, 401 처리, 오류 변환), 도메인별 API 모듈, mock/ (가짜 응답)
  components/   common (Base* 공통 UI), layout (헤더·내비·푸터), ai, 도메인별 폴더
  composables/  공용 훅 (useAiJob 등)
  features/     도메인별 화면 로직 (composables, 규칙 함수)
  router/       index.ts (라우트 + 로그인·권한 가드), 도메인별 라우트
  stores/       auth (Pinia)
  styles/       tokens.css (--ds-* 디자인 토큰), main.css (Tailwind 연결), fonts.css (웹폰트), base.css (전역 기본값)
  types/        API 응답·요청 타입
  utils/        순수 함수 (cn, 날짜, 검증 등)
  views/        화면. 도메인별 폴더
tests/          *.test.mjs
```

## 디자인 토큰 사용 규칙

디자인 값은 `src/styles/tokens.css` 의 `--ds-*` 에만 적고, `src/styles/main.css` 의 `@theme inline` 이 Tailwind 이름(`bg-primary-600`, `text-text-muted`, `text-sm`, `rounded-md`, `font-heading` 등 — Figma 변수 이름)을 붙인다. 화면에서는 이 클래스만 쓰고 색·px 을 직접 적지 않는다(임의 값 `bg-[#...]` 금지). 필요한 토큰이 없으면 임의 값 대신 토큰 추가를 먼저 요청한다.

```html
<!-- X --> <p class="text-[15px] text-[#45576a]">
<!-- O --> <p class="text-body-md text-ink-soft">
```

- 글꼴: 제목 Gothic A1, 본문·버튼 IBM Plex Sans KR, 숫자 Manrope(`font-heading`·`font-body`·`font-number`). `index.html` 의 Google Fonts 링크에 쓰는 굵기를 함께 넣는다.
- 레이어: `z-header`·`z-modal`·`z-toast`. 숫자 z-index 를 새로 만들지 않는다.
- 반응형 기준: 모바일 최소 360px, 768px 이하에서 GNB 햄버거, 데스크톱 컨테이너 최대 1280px(`.container`).
- 자세한 규칙은 [frontend/CLAUDE.md](CLAUDE.md) 를 따른다.

## 공통 컴포넌트

| 컴포넌트 | 용도 |
|---|---|
| `BaseButton` (`components/common/`) | `variant` primary · secondary · ghost · danger, `size` sm · md · lg, `loading`, `disabled`, `block` |
| `BaseCard` | 제목(`title` 또는 `header` 슬롯)·본문·`footer` 슬롯이 있는 카드 |
| `BaseInput` | `v-model`, `label`, `error`(서버 `fieldErrors` 는 `fieldErrorMap()` 으로 바꿔 넘긴다), `hint`, `required` |
| `BaseModal` | `v-model` 로 열고 닫기, Esc·배경 클릭으로 닫힘, 포커스 가둠. S-09 체크아웃에서 사용 |
| `BaseSelect` · `BaseTextarea` | `BaseInput` 과 같은 `v-model`, `label`, `error`, `hint`, `required`. `<option>` 은 기본 슬롯 |
| `BaseConfirm` | 되돌릴 수 없는 동작 확인창(BaseModal 기반). `v-model`, `title`, `message`, `confirmLabel`, `danger`, `loading`, `error`, `@confirm` |
| `BaseEmpty` | 빈 상태 문구 + 기본 슬롯에 버튼 |
| `BaseSpinner` | 로딩 표시 |
| `AiStatus` | `useAiJob` 의 `status` 를 요청 중 / 완료 / 실패·재시도 / 시간 초과로 보여 준다 |

기타

- `useAiJob()`: `start(feature, payload)`, `retry()`, `cancel()`, 반응형 `status` · `result` · `error`. 2초 간격 폴링, 60초 후 시간 초과.
- `useAuthStore()`: `user`, `isLoggedIn`, `isAdmin`, `login()`, `logout()`, `fetchMe()`, `ensureLoaded()`.
- `http.ts`: `toApiError(error)` 로 `{ status, code, message, fieldErrors, requestId }` 를 얻는다. 요청 설정에 `skipAuthRedirect: true` 를 주면 401 이어도 로그인 화면으로 보내지 않는다.
- 라우트 `meta.auth`(회원 전용), `meta.admin`(운영자 전용)은 `router/index.ts` 가드가 처리한다.
