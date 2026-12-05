# 프론트엔드 TypeScript·Tailwind 이관: 분석 (S-10 직무 분석 · S-11 근거 · S-16 변화 흐름)

- 작업자: inji0212 · 브랜치 `feature/frontend-ts-tailwind-setup` · 작성일 2026-12-06
- 규칙: [frontend/CLAUDE.md](../../../frontend/CLAUDE.md) · 앞 단계: [첫 단계 기록](2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md) · 문제와 해결: [트러블슈팅](../troubleshooting/2026-12-06-프론트엔드-분석-이관-브리핑-링크와-테스트-import.md)
- 커밋: b4b1a7c(API·타입) · c21849f(컴포넌트) · 3cadedb(화면). 푸시·PR 전. 팀 합의가 필요한 것은 "확인 필요".

## 한 일
| 영역 | 내용 |
|---|---|
| API·타입 | `api/analyses.js`→`analyses.ts`, `api/analysisTimeline.js`→`analysisTimeline.ts`(둘 다 `git mv`라 이력이 이어진다). 타입은 [types/analysis.ts](../../../frontend/src/types/analysis.ts) 한 곳. 서버 쪽 근거는 `AnalysisResponse`(+`ScoreResponse`), `EvidenceResponse`(+`Item`·`CompetencyLevel`), `AnalysisCreateRequest` record. 서버 모양(`Raw*`)과 화면 모양(`AnalysisScore`·`EvidenceItem` 등)을 나눴고 `normalize*` 는 그대로다 |
| 컴포넌트 8개 | QuadrantBadge·QuadrantChart·ScoreTable·PeriodPicker·BriefingCard·RoleCardPreview·EvidencePanel·AnalysisTimelineCard 를 `<script setup lang="ts">`, 타입 지정 `defineProps`/`defineEmits`, scoped `<style>` 없음(Tailwind 토큰 클래스만)으로 바꿨다. `components/analysis/` 에는 `<style>` 이 하나도 남지 않았다 |
| 나눈 것 | EvidencePanel 491줄 → 패널 110 + EvidenceSummary 47 + EvidenceList 52 + EvidenceListItem 41, 로직은 `useEvidence`(읽기)·`usePanelSheet`(시트 포커스·스크롤 잠금)·`utils/analysisEvidence.ts`. AnalysisTimelineCard 622줄 → 카드 106 + TimelineChart 131 + TimelineTable 89, 로직은 `useAnalysisTimeline`·`utils/timelineView.ts`(좌표·눈금·표 한 줄 계산). BriefingCard 는 결과 표시(BriefingResult)와 체크인 링크 조회(`useBriefingLinks`)를 뺐다 |
| 화면 | `views/record/AnalysisView.vue` 451 → 146줄. 최신 분석 읽기·분석 실행(멱등성 키 재사용, 403 처리)은 `useAnalysisPage`, 주소 쿼리(`?view=table`, `?role=id`)는 `useAnalysisQuery`. 제목 줄·안내 띠·점수 카드는 AnalysisHeader·AnalysisNotice·ScoreOverview |
| 공통 | `BaseChip` 에 `notice`·`danger` 톤, `main.css` 에 `@utility print-exact`(인쇄 때 막대 색 유지)·`animate-sheet-up` 을 더했다. 모두 기존 토큰만 쓴다(임의 값 `bg-[#..]` 0건) |

흐름(S-10): `/analysis` → `useAnalysisPage.load` → `GET /analyses/latest`(없으면 404/빈 응답 → null, 경험 기록이 있는지 `GET /experiences?size=1`) → `normalizeAnalysis` → 화면. "분석하기"는 `validatePeriod` → `POST /analyses`(+`Idempotency-Key`) → 201 본문을 바로 쓴다. 점을 누르면 `router.replace` 로 `?role=` 만 바뀌고 `EvidencePanel` 이 `GET /analyses/{id}/roles/{jobRoleId}/evidence` 를 읽는다.

## 결정
1. **`analysisTimeline` 도 `.ts` 로 옮기고 테스트 import 만 `.ts` 로 고쳤다.** 대안은 JS 로 두는 것(`checkJs: false` 라 TS 가 불러 쓰는 데는 지장 없음)이었다. Node 가 타입을 지워 `.ts` 를 바로 실행하고(`engines` 22.18 이상, CI 24, 첫 단계의 `cn.test.mjs` 가 이미 `../src/utils/cn.ts` 를 불러옴) 순수 함수라 타입 이득이 커서 옮겼다. 조건: 이 파일은 값 import 가 없고 타입 import 만 있어(`@/types/analysis` 는 실행 때 지워짐) node 테스트에서 별칭을 풀 필요가 없다. 값을 `@/…` 로 import 하는 `.ts` 는 node 테스트에서 못 쓴다. 17건 그대로 통과.
2. **타입은 전역 `types/analysis.ts`, 로직은 `features/analysis/composables`, 컴포넌트는 그대로 `components/analysis/`.** 분석 타입은 API·여러 화면(공유·카드·비교)이 함께 써서 전역이고, 컴포넌트 경로는 RoleCardView·ExperimentCompareView·SharedResultView(다른 팀원 JS 화면)가 import 하므로 옮기지 않았다. 새 하위 컴포넌트도 같은 폴더에 뒀다.
3. **색 이름(tone)은 API 에 두고 화면이 토큰으로 바꾼다.** `QUADRANTS`·`ANALYSIS_STATUSES` 의 `tone` 값은 그대로(다른 JS 코드가 쓴다). `utils/analysisTone.ts` 가 `warning→notice` 로 바꿔 `BaseChip` 에 준다.
4. **PeriodPicker 는 공통 `BaseOptionGroup`·`BaseInput(type=date)` 을 쓴다.** 직접 만든 라디오 버튼 스타일을 버렸다. 선택 칸이 진한 파랑 채움에서 연한 파랑+파란 글자(첫 단계의 선택 그룹 모양)로 바뀐다.
5. **시트 전환 기준을 900px 에서 Tailwind `lg`(1024px)로 맞췄다.** 임의 값(`min-[900px]:`)이나 `--breakpoint-*` 새 토큰은 만들지 않았다. 오른쪽 칸 너비 380px 은 `w-95`(=380px, 간격 단위)로 표현했다.
6. **차트 점·4분면 칸 색.** 기존 success-600/warning-600/neutral-500 은 `success-ink`/`notice-ink`/`ink-muted`, 칸 배경은 `success-soft`/`primary-soft`/`surface-soft`/`notice-soft` 로 옮겼다. 근거 패널의 `box-shadow`는 토큰(모달용 하나)뿐이라 뺐다.
7. **변하지 않은 것**: 라우트, API 계약(필드·헤더·쿼리), `normalize*` 규칙, 근거 패널의 포커스 가두기·Esc·스크롤 잠금, 브리핑 멱등성 키(`briefing-{id}`), 분석 요청 키 재사용. mock(`api/mock/analyses.js`)은 건드리지 않았다(mock 안의 `./analyses` 는 mock 자신).

## Figma·토큰과 달라서 확인이 필요한 것
- S-10·S-11·S-16 의 Figma 화면과 눈으로 대조하지 않았다. 지금 모양은 첫 단계에서 정한 토큰·공통 UI 기준이고 옛 레이아웃(구조·문구)을 유지했다. **확인 필요**: Figma 에 이 화면들이 정해져 있으면 대조 필요.
- 연한 빨간 배경 토큰(`danger-soft`)이 없다. "다시 분석 필요" 칩·안내 띠는 흰 배경 + `danger-line` 테두리 + `danger-ink` 글자로 만들었다. 토큰 추가를 요청해야 한다(임의 값으로 때우지 않음).
- 접근성: 4분면 칸 이름·보조 글자의 `ink-muted`(#748498)는 흰 배경 대비 3.8:1 로 AA 미달이다(첫 단계와 같은 확인 필요).
- 시트 기준 1024px(앞 결정 5), 근거 패널의 그림자 없음(결정 6)은 디자인 확인 필요.
- 점 이름·차트 글자는 SVG 속성(`font-size="9"`)으로 두었다(Tailwind 글자 크기 토큰이 CSS px 이라 viewBox 단위와 맞지 않음).

## 검증
- 프런트엔드 폴더에서 `npm run type-check`·`npm run lint`·`npm run build` 통과, `node --test tests/*.test.mjs` 377건 모두 통과(기준 377건, 분석 타임라인 17건 포함). 빌드 CSS 에서 `animate-sheet-up`·`print-exact`·`w-95`·`aspect-16/10`·`max-sm:*`·`fill-current`·`peer-checked` 등이 생성된 것을 확인.
- 브라우저(headless Chrome + `VITE_USE_MOCK=true npm run dev`, CDP 로 조작): `/analysis` 빈 상태 → 기간 칩 선택·직접 지정(날짜 칸 2개) → 최근 30일 분석하기 → 4분면 점 3개와 보류 1건 → 점 클릭으로 `?role=1`·근거 패널 → 표 전환(`?view=table&role=1`) → "근거 보기" → 닫기 → AI 브리핑 받기(근거 링크 4개) → 창 폭을 1280→390 으로 바꾸면 열린 패널이 `role=dialog`(fixed, 본문 `overflow:hidden`, 제목 포커스)로 바뀌고 Esc 로 닫힘 → 390px 표 카드 모양 확인. `/experiments/3/compare` 의 변화 흐름 카드(그래프·범례·표, 속이 빈 점, ▲★ 표시, 390px 표), `/cards` 의 RoleCardPreview, "멘토에게 공유" 모달 열림. **콘솔 오류·경고 0건**(모든 시나리오).
- **하지 않은 것**: 실제 백엔드 연결(mock 만), 공유 열람 화면(`/shared/:token`, QuadrantBadge 를 쓰는 곳)과 멘토 공유 만들기 끝까지, 기준(master) 빌드와의 계산된 스타일 비교(이번에는 안 옮긴 화면에 영향이 없는 추가만 했다: BaseChip 톤 2개, main.css 유틸리티 2개), Figma 픽셀 비교, 키보드 Tab 순환을 눈으로 확인하는 것(코드는 옛 로직 그대로 옮김).

## 남은 작업
- 분석과 이어진 아직 JS 인 것: `api/compare.js`(S-17 전후 비교 API, `analyses.ts` 를 import 해 쓴다), `api/mock/analyses.js`·`api/mock/compare.js`(mock), `composables/useAiJob.js`·`components/ai/AiStatus.vue`(AI 작업 공통), `views/record/RoleCardView.vue`·`ExperimentCompareView.vue`, `views/share/SharedResultView.vue`·`ShareManageView.vue`, `components/share/ShareCreateModal.vue`. `LoadError.vue` 의 scoped CSS 는 일부러 남김(첫 단계 결정).
- 이관 현황(2026-12-06 기준, 측정): `src` 의 `.ts`(d.ts 제외) 33개, `.js` 63개, `.vue` 123개 중 `lang="ts"` 52개, 안 옮긴 `.vue` 71개(scoped `<style>` 68개).
- **다음 조각 제안**: 실험 목록·상세·제안·회고·비교(`api/experiments.js`, `compare.js`, `ExperimentCompareView`), 그다음 공고 탐색(posting), 홈·로그인·마이.
