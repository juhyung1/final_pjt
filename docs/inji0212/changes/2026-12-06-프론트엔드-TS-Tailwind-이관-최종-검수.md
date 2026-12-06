# 프론트엔드 TypeScript·Tailwind 이관: 3단계 최종 검수

- 작업자: inji0212 · 브랜치 `feature/frontend-ts-tailwind-setup` · 작성일 2026-12-06
- 규칙: [frontend/CLAUDE.md](../../../frontend/CLAUDE.md) · 앞 단계: [첫 단계](2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md) · [분석](2026-12-06-프론트엔드-TS-Tailwind-이관-분석.md) · [실험](2026-12-06-프론트엔드-TS-Tailwind-이관-실험.md) · [공고](2026-12-06-프론트엔드-TS-Tailwind-이관-공고.md) · [홈·계정·일정·공유·팀](2026-12-06-프론트엔드-TS-Tailwind-이관-홈-계정-일정-공유-팀.md) · [커뮤니티·챌린지·운영](2026-12-06-프론트엔드-TS-Tailwind-이관-커뮤니티-챌린지-운영.md) · 문제와 해결: [트러블슈팅](../troubleshooting/2026-12-06-프론트엔드-최종-검수-고친-것.md)
- 푸시·PR 전. 팀 합의가 필요한 것은 "확인 필요".
- 후속: 이 검수의 "제안" 중 글꼴·preflight·토큰 이름은 [Figma 기반 재작업 0단계](2026-12-06-Figma-기반-토큰-폰트-브랜드.md)에서 Figma 기준으로 처리했다(preflight 도입, 글꼴 교체, 토큰 이름 정리, 상태 값 갱신).
- 검수 범위: `origin/master..HEAD` 43개 커밋 전체(origin/master 는 `07f79fd` 에서 움직이지 않았다).

## 검사 결과(수정 후 다시 돌린 값)
| 검사 | 결과 |
|---|---|
| `npm run type-check` | 오류 0 |
| `npm run lint` (oxlint + eslint) | 종료 0, 경고·오류 0 |
| `npm run build-only` | 성공, 587 모듈, 초기 JS 214.99 kB(gzip 78.78), CSS 28.34 kB(gzip 5.79), 청크 85개. `INEFFECTIVE_DYNAMIC_IMPORT` 경고 2건(`stores/auth.ts`·`router/index.ts` 가 `api/http.ts` 에서 동적, 다른 곳에서 정적 import)은 origin/master 에서도 있던 구조라 건드리지 않았다 |
| `node --test tests/*.test.mjs` | 377개 중 377 통과, 실패 0 |

## 1. 스타일과 폰트
측정 방법: `VITE_USE_MOCK=true` dev 서버 + headless Chrome(전용 `--user-data-dir`)의 DevTools Protocol 로 `getComputedStyle`, `document.fonts`, `CSS.getPlatformFontsForNode` 를 읽었다.

- **토큰 연결**: `main.ts` 가 `tokens.css` → `main.css` 순서로 불러온다. `@theme inline` 은 변수를 새로 내보내지 않고 유틸리티가 `var(--ds-*)` 를 직접 읽는다. 실제 값: `text-ink` 가 `rgb(17,34,57)`(#112239), `bg-primary` `rgb(67,97,238)`(#4361ee), `text-ink-soft` `rgb(69,87,106)`, `rounded-control` 9px, 모달 `rounded-modal` 16px, 모달 막 `rgba(27,31,39,.55)` z-index 1000, 제목 `font-heading` 34px/700. 빌드 CSS 에 없는 클래스를 찾는 스크립트로 `src` 의 모든 유틸리티 후보를 돌렸고, 생성되지 않은 클래스는 없었다(`select-skill` 은 이벤트 이름).
- **실제 렌더된 글꼴**: 경험 목록·작성, 체크인 모달, 분석(4분면·표·브리핑), 실험 제안·상세·회고·비교, 공고 목록 등 24개 경로, 요소 약 2,700개를 (글꼴·굵기·크기·태그) 묶음으로 확인했다. 제목은 Gothic A1, 본문·버튼·라벨은 IBM Plex Sans KR(`SemiBold` 등 굵기별 실제 얼굴), 숫자(날짜·점수·건수)는 Manrope 로 `isCustomFont=true`. 대체 글꼴로 그려진 곳은 목록 행 끝 `›`(U+203A) 한 글자(IBM Plex 부분집합에 없어 Noto Sans KR 로 대체, 설치된 글꼴이 없으면 `system-ui`).
- **고친 것**: 굵기별 링크 불일치. `font-heading` 에 `font-semibold`(공고·직무 카드 제목, 10곳)·`font-medium`(챌린지 카드 1곳)을 쓰는데 링크엔 Gothic A1 700·800 뿐이었고, 표 숫자(`font-number`, 굵기 지정 없음 = 400)는 Manrope 600~800 뿐이었다. 요청한 굵기 파일이 없으면 브라우저가 가까운 굵기로 대신 그려서 의도와 다르게 보인다. 링크를 `Gothic A1 500;600;700`, `Manrope 400;600;700`(IBM Plex 400~700 은 그대로)로 바꿨고, 어디서도 쓰지 않는 800 두 개를 뺐다. 다시 측정해 세 글꼴 모두 요청 굵기의 실제 파일이 로드됨을 확인했다.
- **상태 색·크기**: 오류(`text-danger-ink` #c2412b, 12px, 테두리 `danger-ink`), 선택(라디오 칩 `primary-soft` 배경·`primary` 테두리·600), 점수 척도 선택(`primary` 배경·흰 글자), 비활성(opacity .5·`not-allowed`), hover(`BaseButton` opacity .9), 포커스(2px `primary` 링)를 강제 pseudo-state 로 확인했다. 줄바꿈은 `word-break: keep-all` 이 `body` 에 있다.
- **중복·하드코딩**: 임의 값(`[..]`) 0건, `#hex`·`rgb()` 는 `tokens.css` 안에만(앱 소스 0건), 인라인 `:style` 은 위치·너비 같은 계산값 4곳뿐(색 없음). 옛 변수 중복은 아래 "고친 것 4" 로 정리했다.
- **Figma 대조**(`final PJT > 최종 화면 및 스크린 플로우`, 읽기 전용): S-06(경험 기록 목록)·S-07(경험 기록 작성)을 `get_design_context` 로 읽어 비교했다. 일치: 화면 제목 34px/굵게/#112239, 부제 15px/#45576a, 라벨 13px/600, 입력 14px, 버튼 14px/600·안쪽 여백 18×11·모서리 9, 칩 12px/600·모서리 13, 카드 모서리 12·테두리 #d9e7f4, 날짜 15px/굵게/#2a3fa8, 오류·필수색 #ff6b4a. **S-09(체크인)·S-10/S-11(분석)은 Figma 값을 읽지 못해 미검증**.
  - 차이(이관 전부터): ① Figma 글꼴 변수는 제목 Jalnan 2·본문 NanumSquare Neo·컴포넌트 S-Core Dream, 코드는 Gothic A1·IBM Plex Sans KR·Manrope 다(`tokens.css` 에 이미 "확인 필요"). ② 상단 메뉴 글자 Figma 16px, 코드 14px(`text-body-sm`, origin/master 도 14px). ③ 목록 행 끝 `›` Figma 20px, 코드 22px(`text-title-md`, 20px 토큰 없음). ④ 수준 칩 글자 Figma "1 도움 받아·2 독립", 코드 "도움 받아·독립"(origin/master 도 번호 없음). 모두 토큰·디자인 확정이 필요해 고치지 않았다(토큰 추가 제안: 글자 20px).

## 2. TypeScript와 빌드
- **남은 JS(의도적)**: `src/api/mock/*.js` 23개(5,160줄). 백엔드 없이 도는 개발용 가짜 응답이고, `tests/*.test.mjs` 가 Node 로 직접 import 해(`node --test`, 변환 단계 없음) JS 여야 한다. 앱 TS 가 이 JS 를 쓰는 곳은 `api/http.ts` 의 동적 import 한 줄뿐이다. 그 밖: `eslint.config.js`(설정), `tests/*.mjs`.
- **`allowJs`·`checkJs` 제거**: 사용처가 위 한 줄뿐이라 `tsconfig.app.json` 에서 지우고 `src/api/mock/adapter.d.ts`(`mockAdapter(config): Promise<AxiosResponse>`)로 대신했다. 이제 TS 는 mock JS 내부를 보지 않고 선언만 믿는다. mock 을 TS 로 옮기면 이 파일을 지운다.
- **`any`·단언**: `any`·`@ts-ignore`·`@ts-expect-error`·`eslint-disable` 0건. `as` 는 5곳을 `instanceof`·`as const`·`typeof` 좁히기로 바꿔 없앴다(`analysisTimeline.ts`·`useModalFocus.ts`·`usePanelSheet.ts`·`CheckinModal.vue`). 남은 `as` 4곳은 경계 단언이라 의도적이다: `http.ts` 3곳(서버 오류 본문 모양), `experiences.ts` 1곳(서버가 `competencyId` 나 `id` 중 하나를 주는 것을 계약으로 믿음, 둘 다 없으면 `undefined` 가 흐름 — 서버 확인 필요).
- **남은 CSS(의도적)**: `styles/tokens.css`(--ds-* 값), `styles/main.css`(Tailwind 연결·`@utility`), `styles/base.css`(리셋·`.container`·`.sr-only`·포커스 링·움직임 줄이기). 앱 `.vue` 의 `<style>` 은 0개. 템플릿만 있는 `.vue` 1개(`ExperienceLevelGuide.vue`, 스크립트 없음). **미이관 JS·CSS 없음**.
- **preflight 보류**: 미전환 화면은 없지만, 24개 경로 2,678개 요소의 계산된 스타일을 preflight 를 껐을 때와 켰을 때 비교하니 차이가 있었다. ① 모든 요소 `border-style: none → solid`(너비 0이라 눈에 안 보임), ② 맨 `<button>` 의 글꼴·색(헤더 햄버거), ③ 역량 선택 칩 버튼 위쪽 안쪽 여백 1px → 0, ④ `<option>` 안쪽 여백 2px → 0, ⑤ `/postings` 체크박스(`size-4.5`) 기본 바깥 여백 3·4px → 0(필터 줄 간격이 바뀜). 켜려면 ②~⑤ 를 컴포넌트마다 클래스로 채워야 하고 화면마다 눈으로 확인해야 해서 이번에는 켜지 않았다. 판단 기준·방법은 이 문서의 비교 스크립트 설명과 [첫 단계 기록](2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md)의 "preflight 결정"에 이어 둔다.

## 3. 머지 위험
- `git fetch origin` 후 `origin/master` 는 `07f79fd`(12/05)에서 그대로다. 이 브랜치 쪽에서 지운 옛 CSS 변수(`tokens.css` 에서 54개: `--color-primary-50~700`, `--color-neutral-*`, `--color-danger/success/warning-*`, `--color-border*`, `--color-surface`, `--color-text-muted/inverse`, `--space-*`, `--radius-*`, `--shadow-*`, `--font-size-*`, `--font-weight-*` 등)를 origin/master 가 쓰는 곳은 없다(같은 시점이라). 
- 위험은 아직 안 합쳐진 작업이다. 다른 워크트리 27개를 확인한 결과 `frontend/` 를 바꾼 곳은 `final_pjt-frontend-rules`(브랜치 `docs/frontend-claude-rules`, `frontend/CLAUDE.md` 추가)와 원격 `feature/A-04-user-role`(`views/admin/AdminUserView.vue` 한 파일)뿐이다.
  - **충돌 예상 파일**: `frontend/CLAUDE.md`(둘 다 새로 만든 파일이라 add/add), `frontend/src/views/admin/AdminUserView.vue`(이 브랜치가 TS·Tailwind 로 다시 씀), 앞으로 `final_pjt-JOB-54`(W3-01 팔로우)가 건드릴 `frontend/src/views/auth/UserProfileView.vue`(이 브랜치가 이미 수정함; 아직 JOB-54 워크트리에는 frontend 변경이 없다).
  - 합친 뒤 옛 변수(`var(--color-primary-600)`, `var(--space-4)` 등)를 쓰는 새 scoped `<style>` 은 값이 비어 색·간격이 사라진다. 팀에 "새 CSS 는 `--ds-*` 와 Tailwind 클래스로, 옛 변수와 scoped `<style>` 은 쓰지 않는다"를 알려야 한다. 이 기록은 W3-01 팔로우 코드를 건드리지 않았다.

## 4. 사용자 흐름(mock, headless Chrome)
경험 기록 → 체크인 → 분석 → 실험(제안 수락·시작) → 회고 제출 → 재분석·비교 → 공고 탐색을 한 세션에서 이어서 했다.

| 단계 | 확인 |
|---|---|
| 경험 작성 `/experiences/new` | 빈 저장 → 종류·한 일·태그 오류 문구(danger 색) → 입력·태그·수준 선택 후 저장 → `/experiences/6` 이동(`router.replace`, 뒤로 가기는 목록 — origin/master 와 같은 코드). 목록 5건 → 상세 |
| 체크인 모달 | 상세에서 자동으로 열림 → 빈 저장 시 "경위를 골라 주세요." → 선택 후 저장 → 닫히고 "체크인을 저장했어요" 와 1건 표시, 뒤로/앞으로 가기 정상 |
| 분석 | "분석하기" → 대기 → 4분면·표·보류 직무 표시, "AI 브리핑 받기" → 결과(해석·근거 링크), 근거 패널 열림 |
| 실험 | 분석의 "실험 제안 받기" 는 직무 없이 `/experiments/proposals` 로 가서 "직무를 먼저 골라 주세요."(origin/master 도 같은 링크, 기존 문제). `?jobRoleId=1` 로 가서 "AI 제안 받기" → 제안 2개 → "이대로 수락" → `/experiments/5` → "시작하기" → 진행 중 → 뒤로/앞으로 가기 정상 |
| 회고 제출 | "회고 쓰고 완료하기" → 빈 제출 "실제로 한 일을 적어 주세요." → 입력 후 저장 → "실험이 완료됐어요" → AI 회고 코칭 결과 |
| 재분석·비교 | `/experiments/5/compare` 전후 비교(두 축·4분면·그래프·표), `/analysis` "다시 분석" 완료 |
| 공고 탐색 | `/postings` 필터·정렬·37건 목록 |
- **미검증**: 서버 오류 후 "다시 시도"(mock 에 UI 에서 쓸 실패 주입이 없음), 실제 백엔드와의 연동, 360px 모바일 화면, 관리자 화면(`/admin/*` 는 일반 로그인에서 `/` 로 돌아감), 키보드만으로 하는 조작.
- **기존 문제(origin/master 에서도 재현)**: 분석 화면의 "실험 제안 받기" 가 직무를 넘기지 않음, 수준 칩 번호, 상단 메뉴 14px.
- **이번 이관에서 생긴 문제(고침)**: 체크인 빈 상태에 Figma 상태 이름이 그대로 보임, 근거 패널 위치, 글꼴 굵기 링크. 자세한 내용은 [트러블슈팅](../troubleshooting/2026-12-06-프론트엔드-최종-검수-고친-것.md).

## 고친 것(요약)
`index.html` 글꼴 링크 · `CheckinPanel.vue` 빈 상태 문구 · `tokens.css` 헤더 높이 변수와 옛 변수 정리 · `base.css`·`main.css` 변수 이름 · `tsconfig.app.json`+`adapter.d.ts` · `as` 5곳 · `README.md` 디자인 토큰 설명.

## 제안(확인 필요)
- 글자 크기 20px 토큰(목록 행 `›`), 메뉴 글자 16px 여부, 수준 칩 번호 표시는 디자인 확정 뒤 반영.
- 글꼴이 Figma 변수(Jalnan 2·NanumSquare Neo·S-Core Dream)와 다르다. 최종 글꼴을 정하면 `--ds-font-*` 세 줄과 `index.html` 링크만 고친다.
- `docs/07_화면설계서.md` 의 토큰 이름(`--color-neutral-*`, `--font-family` 등)은 이관 전 이름이다. 팀 문서라 고치지 않았다.
