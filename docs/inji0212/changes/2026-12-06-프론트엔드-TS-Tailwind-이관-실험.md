# 프론트엔드 TypeScript·Tailwind 이관: 실험(S-12~S-16)과 공통 푸터

- 작업자: inji0212 · 브랜치 `feature/frontend-ts-tailwind-setup` · 작성일 2026-12-06
- 규칙: [frontend/CLAUDE.md](../../../frontend/CLAUDE.md) · 앞 단계: [첫 단계](2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md) · [분석](2026-12-06-프론트엔드-TS-Tailwind-이관-분석.md) · 문제와 해결: [트러블슈팅](../troubleshooting/2026-12-06-프론트엔드-실험-이관-규칙-위반-고친-것.md)
- 푸시·PR 전. 팀 합의가 필요한 것은 "확인 필요".

## 한 일
| 영역 | 내용 |
|---|---|
| 공통 푸터 | `components/layout/AppFooter.vue` 를 만들고 `AppLayout` 에 붙였다. 짧은 화면에서도 푸터가 아래에 붙도록 레이아웃 뿌리를 `min-h-screen flex-col`, `main` 을 `flex-1` 로 했다 |
| API·타입 | `api/experiments.js`·`api/compare.js`·`composables/useAiJob.js` → `.ts`(`git mv`). 타입은 [types/experiment.ts](../../../frontend/src/types/experiment.ts)(서버 `ExperimentDtos` 의 `ProposalResponse`·`ExperimentResponse`·`Retrospective`·요청 record, `ExperimentPrompt` 근거), [types/compare.ts](../../../frontend/src/types/compare.ts)(`CompareResponse`), [types/ai.ts](../../../frontend/src/types/ai.ts)(`AiJobDtos.JobResponse`·`Error`). 서버 모양(`Raw*`)과 화면 모양을 나눴고 `normalize*`·검증 규칙·문구는 그대로다 |
| useAiJob | `useAiJob<TResult>()` 로 결과 모양을 부르는 화면이 정한다(예: `useAiJob<RawBriefing>()`, 회고는 `RawCoaching`). 폴링 간격·60초·재시도·Idempotency-Key 동작은 그대로. 이 때문에 이미 옮긴 `BriefingCard.vue` 한 줄만 고쳤다 |
| 컴포넌트 | `AiStatus`·`ExperimentStatusBadge`(BaseChip 사용)·`RetryIntentInput`·`ProposalCard`·`ExperimentFormModal` 을 `<script setup lang="ts">`·타입 지정 props/emits·scoped `<style>` 없음으로 바꿨다. `components/base/` 대신 `components/common/` 을 쓴다 |
| 나눈 것 | 화면과 큰 컴포넌트를 150줄 아래로 나눴다(가장 큰 것: ExperimentCompareView 140줄, 목록 91줄). composable 은 `features/experiment/composables/`: `useExperimentList`·`useExperimentDetail`·`useExperimentProposals`·`useExperimentRetro`·`useExperimentCompare`·`useExperimentForm`·`useProposalAccept`. 새 컴포넌트: `ExperimentPageShell`(720px 한 단 틀+뒤로 가기)·`ExperimentLoadError`·`ExperimentFacts`·`ExperimentListItem`·`ExperimentStatusTabs`·`ExperimentDetailHeader`·`ExperimentStatusPanel`·`ExperimentStopModal`·`ProposalEvidenceList`·`RetroForm`·`RetroCoaching`·`CompareScoreTable`·`CompareQuadrant`·`CompareEvidenceList`·`CompareBlocked` |
| 화면 | `views/record/` 의 `ExperimentListView`(S-13)·`ExperimentDetailView`(S-14)·`ExperimentProposalView`(S-12)·`ExperimentRetroView`(S-15)·`ExperimentCompareView`(S-16). 각각 339·503·305·496·522줄 → 91·113·125·97·140줄(조립만 한다) |

흐름(예: S-15 회고): `/experiments/:id/retro` → `useExperimentRetro.load` → `GET /experiments/{id}`(진행 중이 아니면 상세로) → 입력 → `validateRetrospective` → `PUT /experiments/{id}/retrospective`(409 면 다시 읽어 같은 회고인지 확인하고 코칭을 이어서 요청) → `POST /ai-jobs`(RETRO, `useAiJob` 폴링) → `normalizeCoaching` → `RetroCoaching`. 라우트·API 경로·쿼리·헤더는 바뀌지 않았다.

## 결정
1. **composable 은 `features/experiment/composables/`, 컴포넌트는 `components/experiment/` 에 둔다.** 분석 때와 같은 이유(옛 경로를 다른 JS 화면이 import 한다). 타입은 API 와 여러 화면이 함께 써서 전역 `types/`, 화면 안에서만 쓰는 `FactRow`·`RetroFormValues`·`CompareRow` 는 `features/experiment/types/view.ts`.
2. **계획 입력은 느슨한 `ExperimentPlanInput` 하나로 검사와 요청에 같이 쓴다.** 대안은 검사 전(문자열·null 허용)과 요청용(숫자 필수) 타입을 따로 두고 검사 뒤에 좁히는 것이었다. 서버가 같은 값을 다시 검사하고 `as` 단언 없이 좁히려면 코드가 늘어서 느슨한 타입 하나로 했다(단점: 타입이 "검사를 통과했는지"는 말해 주지 않는다).
3. **회고 코칭·제안 한도(429) 문구가 쓰는 `status` 를 `AiJobError.status?` 로 열어 뒀다.** 서버 작업 오류에는 없고 요청 자체가 실패한 `ApiError` 에만 있다.
4. **주소 쿼리·모달 열림·저장 후 이동 같은 동작은 옛 코드 그대로 옮겼다.** 목록의 `?status=&page=&new=1`, 제안의 `?jobRoleId=&aiJobId=`, 실험이 바뀌면 열린 창을 닫는 것, 요청 번호(`requestSeq`)로 오래된 응답을 버리는 것, 수락 Idempotency-Key 재사용·4xx 에서만 새 키.
5. **mock(`api/mock/experiments.js`·`compare.js`)은 건드리지 않았다.** mock 이 `../experiments` 를 확장자 없이 import 하는데 vite 가 `.ts` 를 찾아 준다(브라우저로 확인).
6. **스타일.** `StatusBadge` 는 `BaseChip`(주의 색은 `notice`)으로 합쳤고, 상태 탭·다시 하고 싶은 정도 버튼은 선택 그룹 모양(연한 파랑+파란 글자, 첫 단계와 같음)이다. 화면 틀 폭 720px 은 `max-w-180`(간격 단위 180×4px), 480px 에서 바뀌던 레이아웃은 Tailwind `sm`(640px)으로 맞췄다.

## 확인 필요
- **푸터**: Figma 의 푸터 문구·링크를 확인하지 못했다. 서비스 이름과 저작권 한 줄만 있다(서비스 이름이 "직무실험실"/"fitroute" 로 갈려 있는 것은 첫 단계의 확인 필요와 같다).
- **토큰 추가 제안**(추가하지는 않았다): 연한 빨간 배경(`danger-soft`) — 실패 안내·오류 박스는 흰 배경+`danger-line` 테두리로 만들었다(분석 때와 같음). 회색 안내 박스는 `chip-neutral` 색을 가져다 썼는데 "면" 용도 토큰이 따로 필요한지 확인.
- Figma 에서 S-12~S-16 을 눈으로 대조하지 않았다. 구조·문구는 옛 화면 그대로이고 색·간격·글자만 토큰으로 바뀌었다. 비교 표의 "변화"·실험 상태의 색 대응(진행 중=primary, 완료=success, 중단=notice)도 디자인 확인 필요.
- 모바일 전환 기준 480px → 640px(`sm`), 근거 칩 모서리·크기가 `BaseChip` 기준으로 바뀐 것.
- 백엔드 `ExperimentDtos.java` 의 주석이 `frontend/src/api/experiments.js` 를 가리킨다(`.ts` 로 바뀜). 다른 팀원 코드라 고치지 않았다.

## 검증
- 프런트엔드 폴더에서 `npm run type-check`·`npm run lint`·`npm run build` 통과, `node --test tests/*.test.mjs` 377건 모두 통과(기준 377건). `.js` 경로를 import 하던 테스트는 없었다.
- 브라우저(headless Chrome + `VITE_USE_MOCK=true npm run dev`, CDP): 실험 목록(탭 진행 중·완료, 뒤로 가기에 탭 복귀, 푸터가 화면 아래에 붙음) → "직접 작성" 모달(빈 입력 오류 문구, 직무·할 일 입력 후 저장 → 상세) → 시작하기 → 중단 모달 열고 닫기 → 회고(빈 저장 오류, 다시 하고 싶은 정도 4 선택 시 파랑 채움·"선택 안 함", 저장 → 완료 안내 → AI 코칭 근거 칩 링크) → 전후 비교(재분석 중 안내와 새로고침, 완료된 3번 실험의 두 축 표·4분면·새 근거·변화 흐름 카드, 390px 에서 가로 넘침 없음) → "분석 보기"(`/analysis`, 분석하기 → AI 브리핑의 근거 링크 4개) → AI 제안(직무 선택 → 제안 받기 → 카드 2장, 근거 보기, 빈 할 일 오류, "수정해서 수락" → 상세, 뒤로 가기 시 "이미 수락한 제안이에요") → 계획 수정 모달·삭제 확인·중단 사유 입력. **콘솔 오류·경고 0건**(모든 시나리오).
- **하지 않은 것**: 실제 백엔드 연결(mock 만), AI 실패·시간 초과·429·409 회복 같은 오류 응답 경로를 브라우저로 일으키는 것(mock 이 만들지 않음; 코드는 옛 로직 그대로), 키보드 Tab 순서 전체, Figma 픽셀 비교, master 빌드와의 계산된 스타일 비교, 푸터 모바일 폭.

## 남은 작업
- 실험과 이어진 아직 JS 인 것: `api/mock/experiments.js`·`api/mock/compare.js`(mock), `api/challengeView.js`(`listExperiments` 사용), `views/record/RoleCardView.vue`·`views/community/PostFormView.vue`(실험 읽기), `views/share/*`·`components/share/ShareCreateModal.vue`, `components/record/LoadError.vue`(scoped CSS 일부러 남김).
- 이관 현황(2026-12-06 기준, 측정): `src` 의 `.ts`(d.ts 제외) 47개, `.js` 60개, `.vue` 139개 중 `lang="ts"` 78개, 안 옮긴 `.vue` 61개(scoped `<style>` 가 있는 파일 59개). 분석 단계 끝에는 33·63·123·52·71·68 이었다.
- **다음 조각 제안**: 공고 탐색(posting)·직무 상세, 홈·로그인·마이, 커뮤니티·챌린지·일정·팀·공유·운영.
