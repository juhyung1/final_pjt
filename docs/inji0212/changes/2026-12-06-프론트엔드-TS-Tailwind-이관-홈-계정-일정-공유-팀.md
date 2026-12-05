# 프론트엔드 TypeScript·Tailwind 이관: 홈·계정·일정·공유·팀·GitHub 연결

- 작업자: inji0212 · 브랜치 `feature/frontend-ts-tailwind-setup` · 작성일 2026-12-06
- 규칙: [frontend/CLAUDE.md](../../../frontend/CLAUDE.md) · 앞 단계: [첫 단계](2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md) · [분석](2026-12-06-프론트엔드-TS-Tailwind-이관-분석.md) · [실험](2026-12-06-프론트엔드-TS-Tailwind-이관-실험.md) · [공고](2026-12-06-프론트엔드-TS-Tailwind-이관-공고.md) · 문제와 해결: [트러블슈팅](../troubleshooting/2026-12-06-프론트엔드-홈-계정-일정-이관-고친-것.md)
- 푸시·PR 전. 팀 합의가 필요한 것은 "확인 필요".

## 완료한 라우트
`/`(S-05 홈) · `/login`(S-01) · `/signup`(S-02) · `/me`(S-03) · `/users/:id`(S-04) · `/cards`(S-28) · `/schedules`(S-34) · `/shares`(S-31) · `/shared/:token`(S-32) · `/team`(S-30) · `/github`(S-33) · catch-all NotFound. 별도 랜딩 화면은 저장소에 없다(비로그인 `/` 는 로그인으로 간다).

## 한 일
| 영역 | 내용 |
|---|---|
| API·타입 | `home`·`schedules`·`scheduleRules`·`scheduleFlows`·`shares`·`shareRules`·`shareFlows`·`teams`·`teamRules`·`githubConnection`·`githubConnectionRules`·`githubConnectionFlows`·`githubLinks`·`githubLinkRules`·`githubLinkFlows` `.js` → `.ts`(`git mv`), 새 [api/users.ts](../../../frontend/src/api/users.ts)(마이·가입·공개 프로필 호출을 화면에서 모음). 타입은 백엔드 record 기준으로 [types/home.ts](../../../frontend/src/types/home.ts)·[user.ts](../../../frontend/src/types/user.ts)·[schedule.ts](../../../frontend/src/types/schedule.ts)·[share.ts](../../../frontend/src/types/share.ts)·[team.ts](../../../frontend/src/types/team.ts)·[github.ts](../../../frontend/src/types/github.ts). 값 규칙·문구·검사·요청 경로는 그대로다. `challengeView.js` 는 이 화면들이 쓰지 않아 안 옮겼다 |
| node 테스트가 읽는 파일 | 규칙·흐름 `.ts` 는 값 import 없이 타입만 import 하고 서로는 `./xxxRules.ts` 로 부른다. 그래서 `mock/{scheduleStore,shareStore,teamStore,githubLinkStore}.js` 의 import 한 줄씩과 테스트 14개의 import 경로만 `.js`→`.ts` 로 고쳤다. `exploreGoals`·`loadMyPage` 는 `features/account/` 로 옮겼다 |
| 라우터 | `router/scheduleRoutes`·`githubRoutes` `.js` → `.ts`(`RouteRecordRaw[]`). 경로·이름·`meta.auth` 그대로 |
| 화면 줄 수(옛 → 새) | HomeView 299→50 · RoleCardView 492→141 · LoginView 96→44 · SignupView 122→74 · MyPageView 115→56 · UserProfileView 28→34 · ScheduleView 410→125 · ShareManageView 364→125 · SharedResultView 315→62 · TeamView 188→89 · GithubConnectView 308→101 · NotFoundView 22→16. 새로 만든 `.vue` 는 모두 150줄 미만(가장 큰 composable `useRoleCard` 200줄) |
| 새 구성 | `features/account`(composable 4·컴포넌트 5), `features/home`(composable 1·컴포넌트 5), `features/schedule`(composable 2·컴포넌트 2), `features/share`(composable 2·컴포넌트 3), `features/team`(composable 1), `features/github`(composable 1·컴포넌트 1), `features/analysis`(역할 카드 composable·타입), `components/analysis/RoleCardRolePicker`·`RoleCardExperimentPicker` |

흐름(예: 일정 추가): `/schedules` → `useSchedulePage`(`runLoadSchedules` → `GET /schedules?from&to`) → "일정 추가" → `ScheduleFormModal`(옛 JS 컴포넌트 그대로) → `runSaveSchedule`(검사 → `POST /schedules`) → 달을 저장한 일정의 달로 옮기고 다시 불러온다.

## 결정
1. **그대로 둔 JS 컴포넌트**(`components/schedule·share·team·github`, `record/LoadError`)는 props 를 바꾸지 않았다. 대신 화면에서 `null` 대신 `?? undefined` 로 넘겨 타입을 맞췄다(기본값이 같아 동작 같음).
2. **마이페이지 학습 단계**는 서버가 null 이면 고치기 전까지 null 그대로 보낸다(옛 동작). 빈 글자로 바꾸면 DB 값이 ''로 바뀐다(트러블슈팅 1).
3. **인쇄(S-28)**: 옛 `body.role-card-print .header` 규칙은 GNB 를 옮길 때 `.header` 클래스가 사라져 이미 죽어 있었다. `AppHeader` 에 `print:hidden` 한 줄을 넣고 전역 `<style>` 을 없앴다(이제 모든 화면에서 GNB 는 인쇄되지 않는다).
4. **스타일 대응**: 연한 빨간 배경 토큰이 없어 오류 띠·칩은 흰 배경+`danger-line`(앞 단계와 같음). 점수 큰 글자 28px→`display`(34px, `title-md` 22px 와 같은 거리). 공유 점수 열은 `sm`(640px) 미만에서 한 열. 폭 720→`max-w-180`, 640→`max-w-160`, 400→`max-w-100`, 768→`max-w-192`.

## 확인 필요
- **W3-01 팔로우**: 저장소 코드에는 팔로우 UI·API 호출이 아직 없다(백엔드 `GET /users/{id}` 는 `following`·`followerCount` 를 주지만 화면은 안 쓴다). `types/user.ts` 의 `PublicProfile` 에 필드만 적어 두었고 `UserProfileView` 는 옛 모양 그대로다. 팔로우 구현이 머지되면 이 화면 충돌을 확인해야 한다.
- **다른 팀원 파일 수정**: `components/schedule/ScheduleFormModal.vue`·`components/share/ShareCreateModal.vue` 는 주석의 `.js`→`.ts` 한 단어, `components/analysis/RoleCardPreview.vue`(앞 단계 내 파일)는 `budgetMinutes: number | null`, `AppHeader.vue` 는 `print:hidden`, `mock/*.js` 는 import 경로 한 줄이다.
- 토큰 추가 제안(추가 안 함): `danger-soft`. Figma 와 눈으로 대조하지 않았다(구조·문구는 그대로, 색·간격·글자만 토큰).
- 마이페이지·공유 관리·팀·GitHub 의 카드는 `BaseCard`(공통) 기본 모양(패딩 24px)으로 바뀌었다(옛: 16px 패딩+그림자). 홈·일정 등의 링크 밑줄은 옛 모양대로 두었다.
- 옛 팀 문서(`docs/ares-0410/…`)가 `home.js`·`teamRules.js`·`shareRules.js` 같은 옛 경로를 쓴다. 다른 팀원 기록이라 고치지 않았다. [기능과 기록 찾아보기](../../OWNERSHIP.md)는 새 경로로 고쳤다.

## 검증
- 프런트엔드 폴더에서 `npm run type-check`·`npm run lint`·`npm run build` 통과, `node --test tests/*.test.mjs` 377건 모두 통과(기준 377건). 변경한 파일은 prettier 검사 통과.
- 브라우저(headless Chrome 전용 프로필 + `VITE_USE_MOCK=true` dev 서버, CDP, 끝난 뒤 두 프로세스 종료): 로그인 빈 제출 오류 → 가입(중복 확인 미실시 오류·빈 아이디·사용 가능 확인·2단계 입력 후 시작) → 홈 카드 4개·안내·390px → 마이페이지(닉네임·학습 단계·프로필·관심 직무 저장, 새로 들어와 값 유지, 비운 숫자 저장, 탈퇴 모달 열고 취소, 로그아웃) → 공개 프로필 → NotFound 와 홈 이동·뒤로 가기 → 일정(빈 제출 오류·추가·수정·삭제 확인·달 이동) → 분석 후 공유 만들기(링크 한 번 표시)·공유 관리(다시 만들기·회수)·공유 결과(근거 경험 포함·`noindex`/`no-referrer` 메타가 화면을 떠나면 사라짐·만료/회수/근거 삭제/잘못된 링크 안내) → 팀(빈 이름 오류·TESTTEAM 합류·내 기록 공유·펼치기·피드백 등록·경험 상세에서 채택·팀 나가기 확인창) → GitHub(연결 → 결과 띠 후 주소의 `result` 제거 → 해제 확인) → 경험 상세의 GitHub 링크 붙이기·잘못된 주소 오류 → 역할 희망 카드(직무 선택 2개 제한·인쇄 미디어에서 컨트롤·GNB 숨김). 390px 에서 `/`·`/me`·`/schedules`·`/shares`·`/team`·`/github`·`/users/2`·`/cards`·없는 경로·공유 오류 화면 모두 가로 넘침 없음. **콘솔 오류·경고 0건.**
- **하지 않은 것**: 실제 백엔드 연결, 서버 오류(5xx·429 등) 응답 경로, 회원 탈퇴 실제 실행(모달 열기·취소만), 실제 GitHub 승인 이동, 클립보드 복사 성공, 실제 인쇄·PDF 출력(미디어 에뮬레이션만), 키보드 Tab 순서·Figma 픽셀 비교.

## 남은 작업
- 이 구간에서 일부러 남긴 것: `components/{schedule,share,team,github}`·`record/LoadError.vue`, `api/mock/*.js`.
- 이관 현황(2026-12-06, 측정): `src` 의 `.ts`(d.ts 제외) 118개, `.js` 31개, `.vue` 178개 중 `lang="ts"` 144개, 안 옮긴 `.vue` 34개(`<style>` 이 있는 파일 33개). 공고 단계 끝은 78·50·160·114·46(44)이었다.
- **다음 조각 제안**: 커뮤니티(`views/community`·`api/posts.js`·`communityRoutes.js`)·챌린지(`views/challenge`·`api/challenge*.js`)·운영(`views/admin`·`api/admin*.js`)·`router/index.js`, 마지막에 옛 `components/base/` 삭제.
