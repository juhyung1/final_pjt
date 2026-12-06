# 프론트엔드 TypeScript·Tailwind 이관: 공고 탐색·직무·관심 공고·자소서

- 작업자: inji0212 · 브랜치 `feature/frontend-ts-tailwind-setup` · 작성일 2026-12-06
- 규칙: [frontend/CLAUDE.md](../../../frontend/CLAUDE.md) · 앞 단계: [첫 단계](2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md) · [분석](2026-12-06-프론트엔드-TS-Tailwind-이관-분석.md) · [실험](2026-12-06-프론트엔드-TS-Tailwind-이관-실험.md) · 문제와 해결: [트러블슈팅](../troubleshooting/2026-12-06-프론트엔드-공고-이관-정규식-단언-초기화.md)
- 푸시·PR 전. 팀 합의가 필요한 것은 "확인 필요".

## 완료한 라우트
`/postings`(S-19 등록 공고, `?tab=live` 실시간 공공기관) · `/postings/:id`(S-20) · `/postings/:id/cover-letter`(S-35) · `/scraps`(관심 공고, `?tab=applications` 지원 현황 S-21) · `/jobs`(S-17) · `/jobs/:id`(S-18) · `/jobs/:id/gap`(S-22).

## 한 일
| 영역 | 내용 |
|---|---|
| API·타입 | `api/postings`·`postingHelper`·`scraps`·`applications`·`applicationFlows`·`applicationRules`·`jobRoles`·`requirements`·`coverLetter` `.js` → `.ts`(`git mv`). 타입은 서버 record 기준으로 [types/posting.ts](../../../frontend/src/types/posting.ts)(PostingDtos·LivePostingItem·SkillResponse·ScrapController·PostingGapResponse), [application.ts](../../../frontend/src/types/application.ts)(ApplicationDtos), [jobRole.ts](../../../frontend/src/types/jobRole.ts)(JobRole·Baseline), [requirement.ts](../../../frontend/src/types/requirement.ts)(RequirementReviewDtos), [cover.ts](../../../frontend/src/types/cover.ts)에 있다. 서버 모양(`Raw*`)과 화면 모양을 나눴고 `normalize*`·검사 규칙·문구·값 목록은 그대로다. 세 곳에 있던 `cleanParams` 는 [utils/cleanParams.ts](../../../frontend/src/utils/cleanParams.ts) 하나로 모았다 |
| node 테스트가 읽는 파일 | `applicationRules`·`applicationFlows`·`postingHelper`·`coverLetter`·`coverLetterRoutes` 는 값 import 없이 타입 import 만 둔다. 서로 부를 때는 `./applicationRules.ts` 처럼 확장자를 쓴다. 이 때문에 `mock/applicationStore.js`·`scheduleFlows.js`·`scheduleRules.js` 의 import 경로 한 줄씩(`.js`→`.ts`)과 테스트 4개의 import 경로만 고쳤다 |
| 컴포넌트 | `components/posting/` 7개를 `<script setup lang="ts">`·타입 지정 props/emits·scoped `<style>` 없음으로 바꿨다. `DeadlineBadge`→`BaseChip`, `ScrapReasonInput`→`BaseOptionGroup`, 쪽 이동→`BasePager`, 모달→`components/common` 것을 쓴다. 새 컴포넌트 22개(검색 틀·체크칸·종류 탭·공고 머리·요구 역량·스크랩 모달·직무 카드·기준선 카드·갭 줄·자소서 입력/초안/첨삭 결과 등) |
| composable | `features/posting/composables/` 14개: `usePostingList`·`useLivePostings`·`useSkillSearch`·`usePostingDetail`·`useScrapForm`·`useMyApplication`·`usePostingHelper`·`useScrapList`·`useApplicationList`·`useJobList`·`useJobDetail`·`useJobGap`·`useCoverPage`·`useCoverJobs`. 화면 안에서만 쓰는 타입은 `features/posting/types/view.ts` |
| 화면 | 줄 수(옛 → 새): PostingListView 550→114, PostingDetailView 514→120, ScrapListView 85(한 줄에 몰린 코드)→91, JobListView 295→79, JobDetailView 419→93, JobGapView 269→94, CoverLetterView 630→126. 가장 큰 컴포넌트는 MyApplicationPanel 137줄 |
| 라우터 | `router/coverLetterRoutes.js` → `.ts`(`RouteRecordRaw[]`). 경로·이름·`meta.auth` 는 그대로 |

흐름(예: S-19 → S-20 스크랩): `/postings?keyword=…` → `usePostingList`(주소 쿼리 → `filters` → `GET /postings`) → 카드 → `/postings/:id` → `usePostingDetail`(`GET /postings/{id}`) → "관심 공고 저장" → `useScrapForm.save`(`validateScrap` → `POST /scraps`, 409 면 "이미 저장한 공고예요") → "관심 공고 보기" → `/scraps`(`useScrapList`, `GET /scraps`). 라우트·API 경로·쿼리·헤더·재시도·복귀 동작은 바뀌지 않았다.

## 결정
1. **composable 은 `features/posting/composables/`, 컴포넌트는 `components/posting/` 에 둔다.** 앞 단계와 같다. `DeadlineBadge`(HomeView)와 `SkillPicker`(AdminRequirementView)를 다른 JS 화면이 옛 경로로 import 하므로 props·emits 를 바꾸지 않았다.
2. **`$event.target.value` 단언 대신 computed 읽기·쓰기 v-model** (기타 저장 이유 입력칸), **체크 칸은 `FilterCheckbox`(defineModel)** 로 받는다. 타입 단언(`as`)을 쓰지 않기 위해서다(트러블슈팅 2).
3. **스크랩 모달·결과 초기화는 공고 번호(주소)가 바뀔 때 `watch` 로 한다.** 옛 코드는 상세를 다시 불러올 때 "이전 공고가 있고 번호가 다르면" 지웠다. 같은 시점이고 결과가 같다(트러블슈팅 3).
4. **스타일 대응**: 마감 배지 `soon`→`notice`, `expired`·`neutral`→`neutral`; 연한 빨간 배경이 없어 오류 박스는 흰 배경+`danger-line` 테두리(앞 단계와 같음); 필수/우대 제목 색은 `primary-ink`/`success-ink`; 요구 인용 왼쪽 선은 `border-line`. 화면 폭은 상세·자소서 1040px→`max-w-260`, 직무·관심 공고 720px→`max-w-180`, 사이드 320px→`md:w-80`. 반응형은 480→640(`sm`), 900→768(`md`), 직무 카드 4열은 1024(`lg`)에서 바뀐다.

## 확인 필요
- **토큰 추가 제안**(추가하지는 않았다): `danger-soft`(연한 빨간 배경, 앞 단계와 같음). 마감 임박 배지는 노란 `notice` 칩으로 맞췄는데 Figma 확인이 필요하다.
- Figma 에서 S-17~S-22·S-35 를 눈으로 대조하지 않았다. 구조·문구는 옛 화면 그대로이고 색·간격·글자만 토큰으로 바뀌었다. 모서리·글자 크기가 `BaseCard`·`BaseChip`·`BaseButton` 기준으로 바뀌었다(제목 글자는 `title-sm`/`title-md`/`display` 중 가장 가까운 것).
- 반응형 기준 480→640, 900→768, 직무 카드 1023→1024. 쪽 이동 버튼은 `BasePager`(작은 버튼)로 통일했다(S-21 지원 현황의 이전·다음이 예전엔 큰 버튼, 로딩 중 비활성이었음).
- 선택 그룹(저장 이유 4칸)과 탭 모양이 앞 단계의 선택 그룹 모양(연한 파랑+파란 글자)으로 바뀌었다(예전: 진한 파랑 알약).
- 옛 팀 문서(`docs/ares-0410/…`, `docs/juhyung1/…`) 일부가 `api/postings.js` 같은 옛 경로를 링크한다. 다른 팀원 기록이라 고치지 않았다. [기능과 기록 찾아보기](../../OWNERSHIP.md)는 새 경로로 고쳤다.
- `OWNERSHIP.md` 에 앞 단계의 `api/experiments.js`·`compare.js` 옛 링크가 남아 있다(이번 범위 밖).

## 검증
- 프런트엔드 폴더에서 `npm run type-check`·`npm run lint`·`npm run build` 통과, `node --test tests/*.test.mjs` 377건 모두 통과(기준 377건).
- 브라우저(headless Chrome 전용 프로필 + `VITE_USE_MOCK=true npm run dev`, CDP 로 조작, 끝난 뒤 두 프로세스 종료): 로그인 → 공고 목록(검색어·직무·경력·마감 포함·기술 검색→선택→필수만→해제·추천순 일치율·내 공백 역량·필터 초기화·쪽 이동과 뒤로 가기) → 실시간 탭(키워드·쪽 이동·뒤로 가기·등록 탭 복귀) → 역량 조건 칩(`competencyId` 쿼리, ×로 빼기) → 상세(요구 역량 필수·우대, 스크랩 모달에서 빈 이유 오류·선택지·기타 직접 입력·저장, 앱 안에서 다시 저장 시 "이미 저장한 공고예요", 지원 상태 미선택 오류·저장·"지원 현황 보기"·삭제 확인) → AI 공고 도우미 결과 → 관심 공고 목록(수정 모달·이유 변경·삭제 확인, 지원 현황 탭·상태 거르기) → 자소서(빈 입력 오류·초안 생성·근거 없는 문단 안내·문항 더하기/지우기·"이 초안 첨삭받기"로 탭 이동하며 글 옮김·첨삭 결과·글자 수 초과 빨간색) → 직무 목록(검색·초기화·카드·"공고 보기") → 직무 상세(기준선 6개 중 3개) → 경험 공백(채우기→실험 제안, "공고 보기"→역량 칩) → 비회원(상세에서 스크랩 누르면 `/login?redirect=`, AI 도우미·기준선 로그인 안내, `/scraps` 는 로그인으로). 뒤로 가기는 목록·탭·쪽 쿼리가 그대로 돌아왔다. **390px 에서 10개 경로 모두 가로 넘침 없음. 콘솔 오류·경고 0건.**
- **하지 않은 것**: 실제 백엔드 연결(mock 만), 서버 오류(401·403·404·409 외 4xx/5xx, AI 실패·시간 초과·429) 응답 경로를 브라우저로 일으키는 것(mock 이 만들지 않음; 코드는 옛 로직 그대로), mock 이 새로고침마다 비워져서(스크랩·지원 상태는 앱 안 이동으로만 확인) 새로고침 뒤 목록 유지, 클립보드 복사 성공(headless 에서는 "복사하지 못했어요" 안내 경로만 확인), 키보드 Tab 순서·Figma 픽셀 비교, master 빌드와의 계산된 스타일 비교.

## 남은 작업
- 이 구간에서 일부러 남긴 것: `api/mock/{postings,applications,jobRoles,coverLetter,…}.js`(mock), `components/record/LoadError.vue`(scoped CSS), `AdminRequirementView.vue`·`HomeView.vue` 는 `SkillPicker`·`DeadlineBadge` 를 옛 방식으로 부르는 JS 화면.
- 이관 현황(2026-12-06 기준, 측정): `src` 의 `.ts`(d.ts 제외) 78개, `.js` 50개, `.vue` 160개 중 `lang="ts"` 114개, 안 옮긴 `.vue` 46개(scoped `<style>` 가 있는 파일 44개). 실험 단계 끝에는 47·60·139·78·61(59)이었다.
- **다음 조각 제안**: 홈·로그인·마이, 커뮤니티·챌린지·일정·팀·공유·운영(`views/admin`·`views/share`·`views/schedule` 등).
