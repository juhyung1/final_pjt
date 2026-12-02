# 직무실험실 frontend

Vue 3 + Vite + Pinia + Vue Router. JavaScript, Composition API(`<script setup>`).
CSS 라이브러리는 쓰지 않고, 일반 CSS와 디자인 토큰으로 만든다.

## 실행

```sh
npm install
npm run dev        # http://localhost:5173 (/api 는 http://localhost:8080 으로 프록시)
npm run lint
npm run build
```

### 백엔드 없이 실행 (mock 모드)

`/api` 요청을 `src/api/mock/` 의 가짜 응답으로 처리한다. 로그인, AI 작업 흐름, 경험 기록(`/experiences`, `/competencies`)만 있고, 나머지 요청은 404 오류를 돌려준다.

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
  api/          http.js (axios, CSRF, 401 처리, 오류 변환), mock/ (가짜 응답)
  components/
    base/       공통 UI (BaseButton 등)
    layout/     AppHeader, AppLayout
    ai/         AiStatus (AI 요청 상태 표시)
  composables/  useAiJob (AI 작업 요청 + 폴링)
  router/       라우트 + 로그인·권한 가드
  stores/       auth (Pinia)
  styles/       tokens.css (디자인 토큰), base.css (리셋·공통)
  views/        화면. 폴더는 auth · record · job · community · challenge · admin
```

## 디자인 토큰 사용 규칙

`src/styles/tokens.css` 의 CSS 변수를 쓴다. 색과 px 값을 직접 적지 않는다.

```css
/* X */ padding: 12px; color: #3151c4;
/* O */ padding: var(--space-3); color: var(--color-primary-600);
```

- 색: `--color-*` (용도 별칭 `--color-text`, `--color-border`, `--color-surface` 등을 먼저 쓴다)
- 간격: `--space-1`(4px) ~ `--space-16`, 모서리 `--radius-*`, 그림자 `--shadow-*`
- 글자: `--font-size-*`, `--font-weight-*`. 글꼴은 Pretendard → Noto Sans KR → 시스템 글꼴 순이고 웹폰트는 내려받지 않는다.
- 레이어: `--z-*`. 숫자 z-index 를 새로 만들지 않는다.
- 반응형 기준: 모바일 최소 360px, 768px 이하에서 GNB 햄버거, 데스크톱 컨테이너 최대 1280px(`.container`).
  `@media` 안에서는 CSS 변수를 쓸 수 없으니 숫자로 적는다.

## 공통 컴포넌트

| 컴포넌트 | 용도 |
|---|---|
| `BaseButton` | `variant` primary · secondary · ghost · danger, `size` sm · md · lg, `loading`, `disabled`, `block` |
| `BaseCard` | 제목(`title` 또는 `header` 슬롯)·본문·`footer` 슬롯이 있는 카드 |
| `BaseInput` | `v-model`, `label`, `error`(서버 `fieldErrors` 는 `fieldErrorMap()` 으로 바꿔 넘긴다), `hint`, `required` |
| `BaseModal` | `v-model` 로 열고 닫기, Esc·배경 클릭으로 닫힘, 포커스 가둠. S-09 체크인에서 사용 |
| `BaseSelect` · `BaseTextarea` | `BaseInput` 과 같은 `v-model`, `label`, `error`, `hint`, `required`. `<option>` 은 기본 슬롯 |
| `BaseConfirm` | 되돌릴 수 없는 동작 확인창(BaseModal 기반). `v-model`, `title`, `message`, `confirmLabel`, `danger`, `loading`, `error`, `@confirm` |
| `BaseEmpty` | 빈 상태 문구 + 기본 슬롯에 버튼 |
| `BaseSpinner` | 로딩 표시 |
| `AiStatus` | `useAiJob` 의 `status` 를 요청 중 / 완료 / 실패·재시도 / 시간 초과로 보여 준다 |

기타

- `useAiJob()`: `start(feature, payload)`, `retry()`, `cancel()`, 반응형 `status` · `result` · `error`. 2초 간격 폴링, 60초 후 시간 초과.
- `useAuthStore()`: `user`, `isLoggedIn`, `isAdmin`, `login()`, `logout()`, `fetchMe()`, `ensureLoaded()`.
- `http.js`: `toApiError(error)` 로 `{ status, code, message, fieldErrors, requestId }` 를 얻는다. 요청 설정에 `skipAuthRedirect: true` 를 주면 401 이어도 로그인 화면으로 보내지 않는다.
- 라우트 `meta.auth`(회원 전용), `meta.admin`(운영자 전용)은 `router/index.js` 가드가 처리한다.
