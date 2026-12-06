# 프론트엔드 TypeScript·Tailwind 이관: 커뮤니티·챌린지·운영 (마지막 구간)

- 작업자: inji0212 · 브랜치 `feature/frontend-ts-tailwind-setup` · 작성일 2026-12-06
- 규칙: [frontend/CLAUDE.md](../../../frontend/CLAUDE.md) · 앞 단계: [첫 단계](2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md) · [분석](2026-12-06-프론트엔드-TS-Tailwind-이관-분석.md) · [실험](2026-12-06-프론트엔드-TS-Tailwind-이관-실험.md) · [공고](2026-12-06-프론트엔드-TS-Tailwind-이관-공고.md) · [홈·계정·일정·공유·팀](2026-12-06-프론트엔드-TS-Tailwind-이관-홈-계정-일정-공유-팀.md) · 문제와 해결: [트러블슈팅](../troubleshooting/2026-12-06-프론트엔드-커뮤니티-챌린지-운영-이관-고친-것.md)
- 푸시·PR 전. 팀 합의가 필요한 것은 "확인 필요".

## 완료한 라우트
`/community`(S-23) · `/community/new`·`/community/:id(\d+)/edit`(S-25) · `/community/:id(\d+)`(S-24) · `/community/challenges`(S-26) · `/community/challenges/:id`(S-27) · 옛 주소 `/challenges`·`/challenges/:id` 리다이렉트 · `/admin/postings`(A-01) · `/admin/requirements`(A-02) · `/admin/challenges`(A-03) · `/admin/users`(A-04). 라우트 정의·`meta.auth`·`meta.admin`·`meta.guestOnly`·가드 동작·정규식(`\\d+`)은 그대로다.

## 한 일
| 영역 | 내용 |
|---|---|
| API·타입 | `posts`·`challenges`·`challengeStreak`·`challengeView`·`adminPostings`·`adminUsers` `.js` → `.ts`. 타입은 백엔드 record 기준으로 [types/community.ts](../../../frontend/src/types/community.ts)(PostDtos)·[types/challenge.ts](../../../frontend/src/types/challenge.ts)(ChallengeDtos)·[types/admin.ts](../../../frontend/src/types/admin.ts)(AdminUserDtos·AdminPostingController·AdminPostingService). 요청 경로·값 규칙·문구·검사는 그대로, `posts.ts` 의 쿼리 정리만 공통 `utils/cleanParams` 로 바꿨다(같은 동작) |
| 라우터 | `router/index.js`·`communityRoutes.js` → `.ts`(`RouteRecordRaw[]`). `tests/community-routes.test.mjs`·`challenge-streak.test.mjs` 의 import 만 `.ts` 로 |
| 화면 줄 수(옛 → 새) | CommunityListView 380→119 · PostDetailView 532→88 · PostFormView 489→73 · ChallengeListView 250→46 · ChallengeDetailView 754→107 · AdminPostingView 195→86 · AdminUserView 236→68 · AdminChallengeView 465→61 · AdminRequirementView 576→92 |
| 새 구성 | `features/community`(composable 5·컴포넌트 5), `features/challenge`(composable 4·컴포넌트 8), `features/admin`(composable 6·컴포넌트 7·`adminUserText.ts`), `features/team/composables`(2), `features/share/composables/useShareCreate`, 공통 [BaseSegmentedControl](../../../frontend/src/components/common/BaseSegmentedControl.vue)(게시판·검수 상태 전환 탭) |
| 남은 컴포넌트 | `components/{challenge,community,schedule,share,team,github}` 를 `<script setup lang="ts">`·타입 props/emits·Tailwind 로 옮기고 scoped `<style>` 을 없앴다. `TeamSharedItem` 286→115·`ExperienceTeamCard` 282→124·`ShareCreateModal` 249→142 |
| `components/base/` 삭제 | 사용처를 grep 한 결과 이 구간 파일 외에는 없었고, 모두 `components/common` 으로 바꾼 뒤 9개 파일을 지웠다. 삭제 못 한 것 없음 |
| `LoadError.vue` | 사용처가 모두 TS 로 옮겨졌고 Tailwind 로 한 줄씩 대응되어(`flex flex-col items-center gap-3 px-4 py-10 text-center`·`text-danger-ink`·`text-caption text-ink-muted`) scoped CSS 를 없앴다. 이제 앱의 `.vue` 에 `<style>` 이 하나도 없다 |
| 전역 CSS | `tokens.css` 의 옛 변수 중 쓰는 곳이 없는 것(색 단계·간격·모서리·그림자·글자 크기 등 50개 남짓)을 지우고 전역 CSS 가 아직 읽는 18개만 남겼다. `base.css` 는 모든 제목이 글자 크기 유틸리티를 갖는 것을 확인하고 `h1~h3` 글자 크기·`h1~h4` 줄 높이 규칙만 뺐다(margin 초기화·`ul`·`a`·`.container`·`.sr-only`·포커스 링은 유지). `main.css` 는 그대로 |
| 타입 정리 | `FeedbackAuthor` 를 `PostAuthorInfo` 로 합치고(작성자 표시 컴포넌트가 하나), 팀 공유의 `type` 을 `ExperienceType \| ''` 로 좁혔다 |

흐름(예: 댓글 쓰기): `/community/3` → `usePostDetail`(`getPost`) → 글이 오면 `PostCommentSection` 이 만들어지며 `useComments` 가 `GET /posts/3/comments` → "댓글 등록" → `createComment`(`POST /posts/3/comments`) → 서버 기준 쪽 번호·`commentsVer`·`readsDone` 규칙으로 목록·개수 반영.

## 결정
1. **댓글 영역을 컴포넌트로 분리하며 번호표를 바꿨다.** 옛 화면은 글 하나의 `seq`(글을 새로 부를 때마다 올림) 하나로 글·댓글 응답을 함께 버렸다. 지금은 글 `seq`(`usePostDetail`)와 댓글 `seq`(`useComments`, 화면을 떠날 때 올림)로 나눴다. 글을 새로 부르면 `post=null` 이라 댓글 영역이 치워졌다가 새 글이 오면 새로 만들어져 입력·수정 중이던 댓글도 함께 비워진다(옛 `resetPostUi` 와 같은 결과). 트러블슈팅 1.
2. **작성자 표시(`PostAuthor`)는 제자리에 둔다.** `components/community/` 에서 `features/` 로 옮겼다가 팀 피드백 목록도 쓰는 공통 부품이라 되돌렸다.
3. **게시판·검수 상태 탭은 `BaseSegmentedControl` 하나로.** 공고 종류 탭(`PostingKindTabs`)과 같은 모양이라 새 공통 컴포넌트로 모았다(기존 `PostingKindTabs`·`ExperimentStatusTabs` 는 건드리지 않았다).
4. **스타일 대응(토큰이 없는 곳은 가까운 값).** 옛 `h1`(28px)은 `BasePageHeader`(34px, 앞 단계와 같은 결정), 글 제목은 `title-md`(22px). 연한 빨간 배경 토큰이 없어 오류 띠는 흰 배경+`danger-line`(앞 단계와 같음). 목록 카드 그림자(`shadow-sm`)는 토큰이 없어 뺐다. 달력 칸 모서리 4px→`rounded-control`(9px). 챌린지 카드 열은 `auto-fill 280px` 대신 1·2·3·4열(`sm`·`lg`·`xl`). 폭 760→`max-w-190`, 720→`max-w-180`.
5. **임의 값·`any`·`as` 없음.** `min-h-[1em]`·`font-[inherit]`·`flex-[1_1_12rem]` 같은 임의 값은 `min-h-3`·`font-body`·`grow shrink basis-48` 로 바꿨다. 이벤트 대상은 `instanceof HTMLInputElement` 로 좁혔다.

## 남은 JS·CSS
- **의도적으로 남김**: `src/api/mock/*.js` 23개(동작 유지). **`allowJs` 는 유지한다** — `api/http.ts` 가 `import('./mock/adapter')` 를 하므로 끄면 `TS7016`(실제로 꺼 보고 확인). `checkJs` 는 꺼 둔 채다. node 테스트도 mock 스토어를 `.js` 로 읽는다. [tsconfig.app.json](../../../frontend/tsconfig.app.json) 주석만 현재 상태로 고쳤다.
- **의도적으로 남김**: `src/styles/base.css`(preflight 대체 규칙: 요소 margin·목록 초기화·`.container`·`.sr-only`·포커스 링)와 `tokens.css` 상단 18개 기본 변수. preflight 는 도입하지 않았다.
- **미이관(3단계 검수로)**: preflight 도입 여부와 그에 따른 `base.css`·`tokens.css` 상단 블록 정리, Figma 와 눈으로 한 대조, 접근성(키보드 Tab 순서·스크린 리더) 검수. `ExperienceLevelGuide.vue` 는 `<script>` 가 없는 순수 템플릿이라 `lang="ts"` 대상이 아니다.
- 이관 현황(2026-12-06, 측정): `src` 의 `.ts`(d.ts 제외) 147개, `.js` 23개(전부 mock), `.vue` 190개 중 `lang="ts"` 189개(나머지 1개는 스크립트 없음), `<style>` 이 있는 `.vue` 0개.

## 확인 필요
- **다른 팀원 파일 수정(동작 변경 없음)**: `api/challenges`(임주형 담당, 주석 기준)·`api/posts`(유예린 공동 후기 부분)·`api/challengeView`·`mock/*` 는 확장자를 `.ts` 로 바꾸고 타입만 붙였다(`mock/*.js` 는 건드리지 않았다). `components/{schedule,share,team,github}/*`(JL15·JL11·JL16a·JL20)는 props 를 바꾸지 않고 TS·Tailwind 로 옮겼다. `views/admin/*` 는 이름·경로·문구 그대로다.
- **전역 CSS 변수 삭제의 영향**: 다른 팀원이 열어 둔 브랜치(예: W3-01 팔로우 UI)가 `--color-border`·`--space-*`·`--radius-*` 같은 옛 변수를 scoped CSS 에서 쓰면 머지 뒤 값이 비어 보인다. 머지 전에 `grep "var(--"` 로 확인해 `--ds-*`·Tailwind 로 바꿔야 한다. W3-01 팔로우 관련 코드는 건드리지 않았다.
- **mock 에 없는 요청**: `mock/adapter.js` 에 `/admin/postings`·`/admin/users`·`/admin/requirements` 와 챌린지 등록·삭제(multipart)가 없어 mock 모드에서 이 화면들은 "mock 에 없는 요청" 오류 화면이 된다(옛 동작과 같다). 아래 검증은 가짜 서버(브라우저 요청 가로채기)로 했다.
- 후기 "회고에서 불러오기" 기본 선택 칸(실험 내용·실제로 한 일)은 옛 주석대로 유예린과 확인 필요.
- 토큰 추가 제안(추가 안 함): `danger-soft`(연한 빨간 배경), 4px 모서리, 카드 그림자.
- 큰 파일(참고): `useAdminPostings` 247줄·`usePostForm` 238줄·`useChallengeDetail` 217줄·`useComments` 207줄(composable 은 200줄 안팎 허용, 앞 단계 `useRoleCard` 200줄과 같은 기준). `ScheduleFormModal` 172줄·`GithubLinksCard` 154줄은 입력칸이 많은 템플릿이라 그대로 뒀다.

## 검증
- 프런트엔드 폴더에서 `npm run type-check`·`npm run lint`·`npm run build` 통과, `node --test tests/*.test.mjs` 377건 모두 통과(기준 377건). 변경한 파일은 prettier 정리.
- 브라우저(headless Chrome 전용 프로필, CDP, 끝난 뒤 크롬과 dev 서버 종료):
  - `VITE_USE_MOCK=true` dev 서버: 비로그인 `/community/new`·`/community/challenges`·`/admin/users`·옛 `/challenges/1` 이 로그인으로 가고 redirect 값 유지, 공개 `/community`·`/community/1` 은 열림, `/community/abc` 는 NotFound, 로그인 뒤 redirect 복귀, 비관리자의 `/admin/users`·`/admin/challenges` 는 홈(`/`)으로 차단. 커뮤니티 목록(탭 전환·검색·직무 필터·"조건 지우기"·뒤로 가기로 이전 조건 복원)·글 상세(내 글 수정·삭제 버튼, 남의 글·익명 글)·댓글(쓰기·빈 댓글 오류·수정·삭제 확인)·글쓰기(빈 제출 오류 3개·등록·수정·삭제·남의 글 수정 접근 차단·취소·회고에서 불러오기 모달)·챌린지 목록(카드 4개·배지)·상세(카드 클릭·달성도·기록 현황 달력·배지·인증 후보 선택→인증→취소·종류 전환·참여 취소→잠김→다시 참여·시작 전/끝남/없는 챌린지·체크인 인증 내역에서 경험 기록으로 이동·뒤로 가기)·운영 챌린지(목록·빈 제출 오류·삭제 확인창)·공유 만들기 모달(링크 만들기). 390px 에서 `/community`·`/community/1`·`/community/3`·`/community/new`·챌린지 목록·상세 4개 모두 가로 넘침 없음.
  - 가짜 서버(요청 가로채기) + `VITE_USE_MOCK=false` dev 서버로 운영 4화면: 공고 목록·쪽 이동(3쪽)·수정 모달 값 채움·저장·서버 `fieldErrors` 가 칸 아래에·등록·취소·삭제·AI 추출 실행→완료 문구·"추출 검수" 링크, 검수(공고 조건 칩·승인·수정해서 승인·제외·탭 전환·조건 해제), 회원 권한(운영자 변경 불가·검색·결과 없음·뒤로 가기·멘토 부여/회수 문구·409 ADMIN_ROLE_LOCKED 안내와 목록 새로 읽기), 챌린지 등록(성공·시작/종료일 오류·삭제·이미지 5MB 초과/gif 오류·미리보기·빼기). 390px 에서 4화면과 공고 수정 모달 모두 넘침 없음(회원 표는 `overflow-x-auto`, 트러블슈팅 3).
  - **콘솔 오류**: JS 예외·경고 0건. 브라우저 로그에 남은 4xx(401·404·409·400)는 가드·오류 경로를 일부러 확인하려고 가짜 서버가 돌려준 응답이다.
- **하지 않은 것**: 실제 백엔드 연결, 5xx·429 응답 경로, 이미지 실제 업로드(파일 검사·미리보기만), 글 상세 `댓글 더 보기`(50개 초과), 목록 쪽 이동(커뮤니티 20건 초과 데이터가 mock 에 없음), 키보드 Tab 순서·스크린 리더, Figma 픽셀 비교, 실제 인쇄.
