# 프론트엔드 TypeScript·Tailwind 이관 첫 단계 (경험 기록 → 체크인)

- 작업자: inji0212 · 브랜치 `feature/frontend-ts-tailwind-setup` · 작성일 2026-12-06
- 규칙: [frontend/CLAUDE.md](../../../frontend/CLAUDE.md) · 문제와 해결: [트러블슈팅](../troubleshooting/2026-12-06-프론트엔드-Tailwind-레이어와-클래스-병합.md)
- 상태: 1차(도구 + 경험 기록·체크인 + 공통 GNB) 완료. 나머지 화면은 아래 "남은 작업". 푸시·PR 전이고, 팀 합의가 필요한 항목은 "확인 필요"로 표시했다.

## 한 일
| 영역 | 내용 |
|---|---|
| 도구 | `typescript ~6.0.3`(typescript-eslint 가 6.1 미만만 지원), `vue-tsc`, `@vue/tsconfig`, `@types/node`, `tailwindcss`·`@tailwindcss/vite` 4.3, `clsx`, `tailwind-merge`. `jsconfig.json`→`tsconfig.json`(+app/node), `vite.config.ts`, `env.d.ts`, `npm run type-check`(build 가 함께 실행), ESLint 에 TS 규칙(any 금지) |
| 토큰 | [tokens.css](../../../frontend/src/styles/tokens.css)의 `--ds-*` 에만 값이 있고, [main.css](../../../frontend/src/styles/main.css)의 `@theme inline` 이 이름만 붙인다. 빌드된 CSS 에서 `.bg-primary{background-color:var(--ds-color-primary)}` 로 풀리는 것을 확인 |
| 공통 UI | `components/common/`: BaseButton·TextButton·CloseButton·Chip·Card·Empty·Pager·PageHeader·Spinner·Field/Input/Select/Textarea·OptionGroup·Modal·Confirm (+ `useModalFocus`, `utils/field.ts`, `utils/cn.ts`) |
| API·타입 | `api/http.ts`, `api/experiences.ts`, `api/checkins.ts`, `stores/auth.ts`. 타입은 백엔드 record 기준: [types/api.ts](../../../frontend/src/types/api.ts)(ErrorResponse·PageResponse), [types/experience.ts](../../../frontend/src/types/experience.ts)(ExperienceService·CheckinService), [types/auth.ts](../../../frontend/src/types/auth.ts)(UserResponse) |
| 화면 | S-06 `/experiences`, S-07 `/experiences/new`·`/experiences/:id/edit`, S-08 `/experiences/:id`, S-09 1분 체크인 모달, 공통 GNB·레이아웃. 뷰는 조립만 하고 `features/experience/{components,composables,types}` 로 뺐다(목록 349→96줄, 작성 590→96줄, 상세 453→140줄) |

## 결정
1. **Base 컴포넌트는 새로 만들고 `base/` 는 그대로 둔다.** 옛 `components/base/*` 는 60여 파일이 쓴다. Tailwind 유틸리티는 레이어 안이라 옛 scoped CSS 를 덮을 수 없어서 클래스를 덧입히는 방식은 안 된다. 같은 이름의 새 컴포넌트를 `components/common/` 에 두고 옮긴 화면부터 쓴다. 모든 화면을 옮긴 뒤 `base/` 를 지운다.
2. **레이어와 preflight.** `@layer theme, base, components, utilities` 를 먼저 선언하고 옛 `base.css` 는 `layer(base)` 로 가져온다. 레이어 밖에 두면 `button { color: inherit; font: inherit }` 가 유틸리티를 이긴다(트러블슈팅 1). 아직 안 옮긴 컴포넌트의 scoped CSS 는 레이어 밖이라 유틸리티보다 우선한다.
   **preflight 는 가져오지 않는다.** 같은 빌드에 preflight 만 더해 13개 경로의 계산된 스타일을 비교했더니 경로마다 8~196곳이 달라졌다(제목 굵기 700→400, 모든 요소 border-style, 링크 밑줄, `/me` 의 입력칸 패딩·테두리 등). 모든 화면을 옮기면 그때 `@import 'tailwindcss/preflight.css' layer(base)` 를 `base.css` 앞에 넣고 base.css 의 중복 규칙을 지운다. 그 전까지 옮긴 컴포넌트는 맨 `<button>` 에 `border-0 bg-transparent` 를 직접 준다(BaseTextButton·BaseCloseButton).
3. **토큰 이름.** Figma 변수 이름(`--color-primary-600`)은 tokens.css 의 옛 변수와 겹치고 값이 다르다. `--ds-*` 로 새로 두고 Tailwind 이름은 용도 중심(`primary`, `ink`, `line-card`, `rounded-control`)으로 했다. 기본 색·글자 크기·글꼴·모서리·그림자는 `initial` 로 비워 토큰 밖의 값은 만들 수 없다. 임의 값(`bg-[#...]`)은 이관한 파일에 하나도 없다.
4. **글꼴.** 제목 Gothic A1, 본문·버튼 IBM Plex Sans KR, 숫자 Manrope 를 index.html 의 Google Fonts 로 불러오고 `--ds-font-*` 로 둔다. **확인 필요**: Figma 의 글꼴 변수는 현재 제목 Jalnan 2, 본문 NanumSquare Neo, 컴포넌트 S-Core Dream 이다(S-06·S-07·S-09 에서 확인). 바꿀 때는 tokens.css 세 줄과 index.html 링크만 고친다. 본문 글꼴이 바뀌어 안 옮긴 화면의 글자 모양도 달라진다.
5. **allowJs 유지.** 아직 JS 65개·`lang="ts"` 없는 `.vue` 80개가 있어 `allowJs: true`, `checkJs: false`, ESLint `scriptLangs: ['ts','js']` 를 유지한다.

## Figma 와 달라서 확인이 필요한 것
- 체크인 경위 이름: 코드 "스스로 하고 싶어서/맡겨져서/꼭 해야 해서/그 밖의 이유", Figma "스스로/맡겨져서/필수라서/기타". 코드 값을 유지했다.
- Figma 에 있고 코드·API 에 없어 넣지 않은 것: S-06 "내 팀 보기" 버튼, S-07 "AI 역량 추천" 카드(API 없음), 체크인 항목의 "관련 직무" 이름(직무 조회 필요), GNB 알림 벨·계정 드롭다운·fitroute 로고(서비스 이름이 "직무실험실"/"fitroute" 로 갈려 있음), 푸터.
- 필터 라벨을 Figma 대로 "기간 시작/기간 끝", 목록 날짜를 `MM/DD`(연도는 `title`)로 보여 준다.
- 접근성: `ink-muted`(#748498)는 흰 배경 대비 3.8:1, `success-ink` 칩은 3.8:1 이라 AA(4.5:1) 미달이다. 설명 글자에는 쓰지 않았다. 토큰 값 조정은 디자인 확인 필요.

## 검증
- `npm run type-check`, `npm run lint`, `npm run build`, `node --test tests/*.test.mjs`(377건, 기준선은 374건 + cn 3건) 모두 통과.
- 기준선(master 65a8b2a) 빌드와 현재 빌드를 mock 모드로 띄워 안 옮긴 화면 13개 경로의 계산된 스타일(글꼴 제외 26개 속성)을 요소별로 비교: `/` 에서 ExperienceTypeBadge(칩 모양이 바뀐 것, 의도) 24건 외 **차이 0건**.
- 브라우저(headless Chrome + mock, `npm run dev` 와 `VITE_USE_MOCK=true`)에서 확인: 목록 필터·쿼리 유지, 검증 오류 표시와 첫 오류 칸 포커스, 작성→상세→체크인 모달 자동 열림, 체크인 추가(점수 선택·재클릭 해제)·저장 후 안내와 "직무 분석 보기" 이동, 수정 화면 불러오기·취소, GNB 현재 메뉴·모바일 햄버거·로그아웃. 콘솔 오류 0건. `document.fonts` 에서 Gothic A1·IBM Plex Sans KR·Manrope 모두 loaded, 제목/본문/버튼/입력/날짜의 computed font-family 가 토큰대로.
- **하지 않은 것**: 실제 백엔드 연결(mock 만), 삭제 확인창의 실제 삭제, 실험 제출·회고·재분석·공고 흐름의 저장·재시도(이관 전 화면이라 이동과 렌더만 확인), Figma 와의 픽셀 비교(눈으로 S-06·S-07·S-09 를 대조했고 자동 비교는 없음).

## 남은 작업 (2026-12-06 기준)
- `src` 에 `.ts` 22개(이관), `.js` 65개(api 34, api/mock 23, router 5, 규칙·플로 파일 등), `.vue` 114개 중 `lang="ts"` 34개(공통 17·경험 기록 흐름 포함), 안 옮긴 `.vue` 80개(scoped `<style>` 사용 78개).
- 안 옮긴 `.vue` 위치: components/analysis 8·experiment 4·posting 8·team 5·challenge 4·share 2·base 9(옛 공통, 마지막에 삭제)·그 밖 6, views/record 8·job 7·admin 4·auth 4·community 3·challenge 2·share 2·github 1·schedule 1·team 1·NotFound 1.
- **일부러 남긴 CSS**: tokens.css 의 옛 변수 블록(안 옮긴 화면용, 마지막에 삭제), base.css(전역 리셋 — preflight 도입 때 합침), `LoadError.vue` 의 scoped CSS(40여 화면이 쓰고 Figma 에 모양 없음), 지도·외부 라이브러리 CSS 는 없음.
- **보류**: W3-01 팔로우 프론트엔드는 이 브랜치에 없고(`feature/JOB-54-follow` 쪽 작업) 이관하지 않았다. 그 브랜치가 합쳐진 뒤 옮긴다.
- **다음 조각 제안**: 분석(`api/analyses.js` → `analyses.ts` 와 `types/analysis.ts` 를 `AnalysisResponse` 계열 record 기준으로, `AnalysisView`·`components/analysis/*` 8개, `EvidencePanel` 491줄·`AnalysisTimelineCard` 622줄은 하위 컴포넌트로 나눠야 한다). 그다음 실험 목록·상세·제안·회고·비교(`api/experiments.js`), 공고 탐색(posting), 홈·로그인·마이.
