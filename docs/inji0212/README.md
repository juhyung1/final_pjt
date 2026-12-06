# inji0212 (이인지) 개발 기록

- GitHub ID: inji0212 (연결된 GitHub 계정 확인)
- 담당 기능: DB 스키마·Mapper
- [기능과 기록 찾아보기](../OWNERSHIP.md)
- 작성 기준: [팀 핸드북](../TEAM_HANDBOOK.md). 파일은 유형별 폴더(decisions·changes·troubleshooting·handoffs)에 있고, 아래 목차는 영역별로 묶었다.

## 데이터

| 날짜 | 작업 | 요약 | 기록 |
|---|---|---|---|
| 2026-12-01 | W1-01b DB 스키마와 첫 Mapper | ERD v1.3의 필수 테이블 32개를 루트 `schema.sql`에 통합하고 빈 DB에 수동 적용한다. MySQL 8.4.11 빈 DB에서 테이블 32개·직무 4건, 통합 테스트 6건 통과 | [변경](changes/2026-12-01-db-스키마와-첫-mapper.md) · [트러블슈팅](troubleshooting/2026-12-01-mysql-h2-스키마-차이.md) |
| 2026-12-04 | WD-01 JL11 팀 테이블 4개 | `team`·`team_member`·`team_share`·`peer_feedback`을 `schema.sql`과 운영 마이그레이션에 추가. 경험 삭제와 탈퇴가 FK로 막히지 않게 삭제 순서를 고침(남의 경험에 쓴 피드백·내가 만든 팀은 보존). API·화면은 유예린 후속. 전체 테스트 428건 통과(건너뜀 2) | [변경](changes/2026-12-04-JL11-팀-테이블.md) |
| 2026-12-05 | WD-01 JL15·JL16 테이블 3개와 공유 공개 경로 | `share_link`·`oauth_account`·`evidence_link`를 `schema.sql`과 운영 마이그레이션에 추가. 탈퇴·경험 삭제가 FK로 막히지 않게 삭제 순서를 고치고, `GET /api/shared/*`만 비로그인으로 열었다(한 단계 와일드카드). 전체 테스트 480건 통과(건너뜀 2) | [변경](changes/2026-12-05-JL15-JL16-테이블.md) |
| 2026-12-05 | WD-01 알림 API·SSE 구현 | 알림 목록·`unread-count`·읽음·전체 읽음·SSE `stream` 5개 API 구현. 새 알림은 저장 트랜잭션이 커밋된 뒤 열린 연결에 `notification`·`unread-count`로 전송(회원당 5개·25초 heartbeat·30분 타임아웃, 재연결 B안). 채택 알림은 피드백당 한 건(`dedupe_key`)이라 취소 후 재채택도 중복 없음. 전체 테스트 1021건 통과(건너뜀 2) | [변경](changes/2026-12-05-WD-01-알림-API-SSE-구현.md) · [트러블슈팅](troubleshooting/2026-12-05-WD-01-알림-API-SSE-구현-중-문제.md) |
| 2026-12-05 | WD-01 알림 API 명세·SSE 결정 (제안) | 알림 조회·`unread-count`·읽음·전체 읽음·SSE `stream` 5개 API를 [명세 2.15](../직무실험실_API명세_초안_v1.3.md)에 제안으로 적었다. 응답 필드·오류(새 코드 `NOTIFICATION_NOT_FOUND` 제안)·SSE 이벤트 원문, 재연결 A/B안 비교(결정 대기), Nginx 운영 설정 목록. 구현·프론트는 다음 작업. 문서만 바꿈 | [결정](decisions/2026-12-05-WD-01-알림-API-SSE.md) · [트러블슈팅](troubleshooting/2026-12-05-WD-01-알림-명세-병합-충돌.md) |
| 2026-12-04 | WD-01 알림 기반 | `notification` 테이블과 이벤트 6개·AFTER_COMMIT 리스너·`NotificationService`(REQUIRES_NEW, 자기 자신·탈퇴자·중복 dedupe_key 건너뜀). 탈퇴 때 받은 알림을 지운다. 발행 줄은 각 담당자가 넣고, 조회 API·화면은 다음 PR. 전체 테스트 568건 통과(건너뜀 2) | [변경](changes/2026-12-04-WD-01-알림-기반.md) · [트러블슈팅](troubleshooting/2026-12-04-WD-01-알림-ERD-병합-충돌.md) |
| 2026-12-07 | WD-01 경험→역량 추천 (B1) | `ai_job` 기능 `SKILL_TAG`와 `skill_tag_suggestion` 테이블. 경험의 type·task만 AI에 보내 역량 최대 3개를 추천받고, 사람이 수락(경험 태그 추가)·거절한다. 추천 조회·수락 API 2개, 경험 삭제·탈퇴 삭제 순서, 채택률 집계 쿼리. 전체 테스트 653건 통과(건너뜀 2) | [변경](changes/2026-12-07-WD-01-역량-추천.md) · [트러블슈팅](troubleshooting/2026-12-07-WD-01-역량-추천-채택률-쿼리와-revision-기준.md) · [수락 시 분석 STALE](troubleshooting/2026-12-05-WD-01-역량-추천-수락-시-분석-STALE.md) |

## 백엔드

| 날짜 | 작업 | 요약 | 기록 |
|---|---|---|---|
| 2026-12-01 | 세션 인증 통합 | 세션 인증을 붙일 때 생긴 CORS 출처(127.0.0.1)와 CSRF 토큰 문제를 정리한 소급 기록 | [트러블슈팅](troubleshooting/2026-12-01-세션-인증-통합-cors.md) |
| 2026-12-02 | W1-04 회원 정보·프로필 | 내 정보·실험 제약·관심 직무 API와 마이페이지, 공개 프로필(이름 제외). 탈퇴는 비밀번호 확인 후 개인 기록 삭제, 글·댓글은 보존. 매 요청마다 계정 상태를 DB로 확인 | [변경](changes/2026-12-02-회원-정보-프로필.md) · [트러블슈팅](troubleshooting/2026-12-02-탈퇴-경합과-csrf-발급-실패.md) |
| 2026-12-02 | W1-07 경험 기록 API | 경험과 역량 태그 1개 이상 생성, 날짜·종류·역량 조회(페이지 크기 50 제한), 수정 시 revision 증가. 경험 수정은 근거 분석을 STALE로, 삭제는 INVALIDATED로 | [변경](changes/2026-12-02-경험-기록-api.md) |
| 2026-12-02 | W1-09 1분 체크인 | `/api/checkins` POST·GET·PATCH·DELETE. 체크인이 바뀌면 해당 날짜를 포함하는 분석을 STALE로 표시. 같은 회원의 입력 변경과 분석 생성은 행 잠금으로 직렬화 | [변경](changes/2026-12-02-1분-체크인.md) · [트러블슈팅](troubleshooting/2026-12-02-체크인-분석-동시성.md) |
| 2026-12-02 | W2-08 관심 공고 스크랩 | 저장 이유(필수 50자)·메모(선택 500자), 중복 저장 409, 남의 스크랩 404. 저장 시 제목·회사·마감일을 복사한 스냅샷을 쓴다. 기존 DB는 마이그레이션 필요 | [변경](changes/2026-12-02-관심-공고-스크랩.md) · [트러블슈팅](troubleshooting/2026-12-02-테스트-csrf-공유-컨텍스트.md) |
| 2026-12-02 | W3-01 팔로우·팔로잉 API | 팔로우 201, 해제 204, 팔로워·팔로잉 목록(최근순, `size` 1~50). 자기 자신 409. 요청자·대상 행을 id 작은 쪽부터 잠가 탈퇴와의 경합을 막음 | [변경](changes/2026-12-02-팔로우-팔로잉-api.md) · [트러블슈팅](troubleshooting/2026-12-02-팔로우-탈퇴-경합-잠금-순서.md) |
| 2026-12-02 | W3-04 회원 권한·회원 목록 API | ADMIN만 호출해 회원을 찾고 MENTOR 권한을 주고 거둔다. 비밀번호 해시·이름은 응답에 넣지 않음. 검색 LIKE 이스케이프는 `'!'`로 통일 | [결정](decisions/2026-12-02-회원-권한-API.md) · [트러블슈팅](troubleshooting/2026-12-02-like-이스케이프-mysql-h2.md) |
| 2026-12-02 | W2-11 운영자 공고 관리 | `GET /api/admin/postings`(직무·조정/평가 구분·최근 EXTRACT 작업 상태)와 등록·수정·삭제·추출 실행. 관리자 경로는 ADMIN으로 제한 | [변경](changes/2026-12-02-운영자-공고-관리.md) · [트러블슈팅](troubleshooting/2026-12-02-공고-추출-교착과-늦은-응답.md) |
| 2026-12-02 | W3-02 게시판·댓글·직무별 후기 API | 명세 2.10에 없던 응답 모양·작성자 표현·오류 코드를 정했다. 비공개 글은 목록에서 빼고 상세·댓글은 작성자 아니면 404 | [결정](decisions/2026-12-02-게시판-댓글-API.md) · [트러블슈팅](troubleshooting/2026-12-03-게시판-비공개-글과-잠금-순서.md) |
| 2026-12-02 | W2-05 개인화된 홈 API | `GET /api/home`으로 경험·체크인·실험·스크랩 요약을 한 번에 준다. 같은 실험이 진행 중과 회고할 실험에 같이 오지 않게 서버가 분류(제안, 유예린 확인 필요) | [결정](decisions/2026-12-02-홈-API.md) · [트러블슈팅](troubleshooting/2026-12-02-mybatis-1차-캐시-테스트.md) |
| 2026-12-03 | W2-08 스크랩 마감 여부 | 스크랩 응답에 `expired` 추가. 저장한 마감일이 서울 기준 오늘보다 이전이면 true, 오늘 마감이거나 마감일 없음이면 false | [변경](changes/2026-12-03-스크랩-마감-여부.md) · [트러블슈팅](troubleshooting/2026-12-03-스크랩-마감-서울-기준.md) |

## 화면

| 날짜 | 작업 | 요약 | 기록 |
|---|---|---|---|
| 2026-12-03 | W3-02 게시판 화면 S-23·S-24·S-25 | 빈 화면이던 세 화면을 만든다. S-23은 게시판 탭·직무·검색어·페이지를 주소에 두고 최신순 20개씩 보여 준다. S-25 후기 작성은 유예린과 공동 | [변경](changes/2026-12-03-게시판-화면.md) · [트러블슈팅](troubleshooting/2026-12-03-화면-늦은-응답-13건.md) |
| 2026-12-06 | 프론트엔드 TS·Tailwind 이관 첫 단계 | 경험 기록(S-06·S-07·S-08)과 1분 체크인(S-09), 공통 GNB 를 TypeScript·Tailwind 로 옮기고 토큰(`tokens.css`)·글꼴·공통 UI(`components/common`)를 세웠다. preflight 를 쓰지 않는 이유와 남은 화면 목록 포함 | [변경 기록](changes/2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md) · [트러블슈팅](troubleshooting/2026-12-06-프론트엔드-Tailwind-레이어와-클래스-병합.md) |
| 2026-12-06 | 프론트엔드 TS·Tailwind 이관: 분석 | 직무 분석(S-10), 근거 패널(S-11), 변화 흐름 카드(S-16)와 `api/analyses`·`analysisTimeline` 을 TypeScript·Tailwind 로 옮기고 EvidencePanel·AnalysisTimelineCard 를 하위 컴포넌트·composable 로 나눴다. 새 토큰 요청(danger-soft)·시트 기준 1024px 등 확인 필요 포함 | [변경 기록](changes/2026-12-06-프론트엔드-TS-Tailwind-이관-분석.md) · [트러블슈팅](troubleshooting/2026-12-06-프론트엔드-분석-이관-브리핑-링크와-테스트-import.md) |
| 2026-12-06 | 프론트엔드 TS·Tailwind 이관: 실험 | 실험 목록·상세·제안·회고·비교(S-12~S-16)와 `api/experiments`·`api/compare`·`useAiJob`·AiStatus 를 TypeScript·Tailwind 로 옮기고 화면을 composable·하위 컴포넌트로 나눴다. 공통 푸터(AppFooter)를 더했다. 푸터 문구·토큰 추가(danger-soft) 등 확인 필요 포함 | [변경 기록](changes/2026-12-06-프론트엔드-TS-Tailwind-이관-실험.md) · [트러블슈팅](troubleshooting/2026-12-06-프론트엔드-실험-이관-규칙-위반-고친-것.md) |
| 2026-12-06 | 프론트엔드 TS·Tailwind 이관: 공고·직무·자소서 | 공고 검색(S-19 등록·실시간)·상세(S-20)·관심 공고/지원 현황(S-21)·직무 목록/상세/경험 공백(S-17·S-18·S-22)·자소서(S-35)와 공고·스크랩·지원 상태·직무·자소서 API 9개를 TypeScript·Tailwind 로 옮기고 화면을 composable·하위 컴포넌트로 나눴다. 토큰 추가 제안(danger-soft)·반응형 기준 변경 등 확인 필요 포함 | [변경 기록](changes/2026-12-06-프론트엔드-TS-Tailwind-이관-공고.md) · [트러블슈팅](troubleshooting/2026-12-06-프론트엔드-공고-이관-정규식-단언-초기화.md) |
| 2026-12-06 | 프론트엔드 TS·Tailwind 이관: 홈·계정·일정·공유·팀·GitHub | 홈(S-05)·로그인·가입·마이·공개 프로필(S-01~S-04)·역할 희망 카드(S-28)·일정(S-34)·공유 관리·결과(S-31·S-32)·팀(S-30)·GitHub 연결(S-33)·NotFound 와 관련 API 15개를 TypeScript·Tailwind 로 옮기고 화면을 composable·하위 컴포넌트로 나눴다. W3-01 팔로우 코드는 건드리지 않음, 확인 필요 포함 | [변경 기록](changes/2026-12-06-프론트엔드-TS-Tailwind-이관-홈-계정-일정-공유-팀.md) · [트러블슈팅](troubleshooting/2026-12-06-프론트엔드-홈-계정-일정-이관-고친-것.md) |
| 2026-12-06 | 프론트엔드 TS·Tailwind 이관: 커뮤니티·챌린지·운영 | 커뮤니티(S-23~S-25)·챌린지(S-26·S-27)·운영(A-01~A-04) 화면과 `api/posts`·`challenges`·`challengeStreak`·`challengeView`·`adminPostings`·`adminUsers`·라우터를 TypeScript·Tailwind 로 옮기고, 남은 일정·공유·팀·GitHub 컴포넌트와 옛 `components/base` 삭제·전역 CSS 정리를 마친 마지막 구간 기록 | [변경 기록](changes/2026-12-06-프론트엔드-TS-Tailwind-이관-커뮤니티-챌린지-운영.md) · [트러블슈팅](troubleshooting/2026-12-06-프론트엔드-커뮤니티-챌린지-운영-이관-고친-것.md) |
| 2026-12-06 | 프론트엔드 TS·Tailwind 이관: 3단계 최종 검수 | 이관 전체(`origin/master..HEAD`)를 다시 검사(type-check·lint·build·테스트 377)하고 브라우저로 스타일·글꼴·사용자 흐름을 확인. 글꼴 굵기 링크·체크인 빈 상태 문구·근거 패널 위치·옛 전역 변수·`allowJs`·`as` 를 고치고 preflight 는 계산된 스타일 비교 뒤 보류 | [변경 기록](changes/2026-12-06-프론트엔드-TS-Tailwind-이관-최종-검수.md) · [트러블슈팅](troubleshooting/2026-12-06-프론트엔드-최종-검수-고친-것.md) |
| 2026-12-06 | Figma 기반 재작업 0단계: 화면 인벤토리·토큰·폰트·브랜드·공통 컴포넌트 | Figma `최종 화면 및 스크린 플로우`(프레임 56개)를 라우트·Vue 파일과 대조하고, Figma 변수(색 52·토큰 24·서체 17·그림자 3)를 `tokens.css` 로 옮겨 이름을 Figma 기준으로 정리, 글꼴을 Jalnan 2·NanumSquare Neo·S-Core Dream 으로 교체, fitroute 로고·파비콘·상단바·푸터 반영, preflight 도입, 공통 컴포넌트를 Figma 컴포넌트 세트와 맞춤 | [변경 기록](changes/2026-12-06-Figma-기반-토큰-폰트-브랜드.md) · [인벤토리](decisions/2026-12-06-Figma-화면-인벤토리.md) · [트러블슈팅](troubleshooting/2026-12-06-Figma-기반-재작업-0단계.md) |
| 2026-12-06 | Figma 기반 재작업 1구간: 랜딩·온보딩·경험 기록(목록·작성·상세)·1분 체크인·진행 기록 | 프레임 11개를 프레임 값 그대로 구현: 랜딩 `/welcome`(비회원 `/` 이동), 온보딩 4단계 모달, S-06~S-09, WF28 `/analysis/progress`. 프레임 값 버튼(`size="frame"`)·입력칸으로 공통 컴포넌트 조정, AI 역량 추천(mock). 테스트 383 통과 | [변경 기록](changes/2026-12-06-Figma-1구간-경험-체크인.md) · [인벤토리](decisions/2026-12-06-Figma-화면-인벤토리.md) · [트러블슈팅](troubleshooting/2026-12-06-Figma-1구간-경험-체크인.md) |
| 2026-12-06 | Figma 기반 재작업 2구간: 직무 분석·근거 패널·AI 브리핑·실험(제안·목록·상세·회고·전후 비교)·역할 희망 카드 | 프레임 9개를 프레임 값 그대로 구현. S-10 "실험 제안 받기"가 직무를 넘기도록 수정(`?jobRoleId=`), 실제 백엔드 확인에서 나온 이관 버그 3건(진행 기록 size 50, 처음부터 열린 모달 포커스, 360px 넘침) 수정. 테스트 395 통과 | [변경 기록](changes/2026-12-06-Figma-2구간-분석-실험.md) · [인벤토리](decisions/2026-12-06-Figma-화면-인벤토리.md) · [트러블슈팅](troubleshooting/2026-12-06-Figma-2구간-분석-실험.md) |

## 테스트·점검

| 날짜 | 작업 | 요약 | 기록 |
|---|---|---|---|
| 2026-12-03 | WT-02 권한·세션·CSRF 교차 테스트 | NF1305·NF1306을 `SecurityCrossTest` 201건으로 증명한다. 실제 로그인과 CSRF 쿠키로 남의 데이터가 섞이는지 본다. 제품 코드 변경 없고 구멍은 발견되지 않음 | [변경](changes/2026-12-03-권한-세션-CSRF-교차-테스트.md) · [트러블슈팅](troubleshooting/2026-12-03-교차-테스트-실패와-격리.md) |
| 2026-12-03 | W0-08b 대조 뒤 명세 보완·ERD 대조 | API 명세 2.1 회원·2.8 JL04 스크랩·JL18 운영자 공고에 상태·오류 코드를 적고 ERD를 코드에 맞춤. 코드 2건(`explore_goal` 값 검사, `eval_split` 기본값) | [변경](changes/2026-12-03-W0-08b-대조-명세-보완.md) · [트러블슈팅](troubleshooting/2026-12-03-W0-08b-csrf-테스트-공유상태와-탐색목표-화면-불일치.md) |

## 협업·자동화

| 날짜 | 작업 | 요약 | 기록 |
|---|---|---|---|
| 2026-12-03 | 이슈 자동 기록 (제안) | fix PR·CI 실패·Codex 지적·변경 요청으로 한 번에 통과하지 못한 PR을 병합할 때 `[버그]`·`[트러블슈팅]` 이슈로 남긴다. PR 템플릿에 `## 트러블슈팅` 절 추가 | [결정](decisions/2026-12-03-이슈-자동-생성.md) · [트러블슈팅](troubleshooting/2026-12-04-이슈-자동-기록-codex-지적.md) · [대상·본문 조정](troubleshooting/2026-12-04-자동-이슈-대상과-본문-조정.md) |
| 2026-12-05 | 수치 기록 규칙 (제안) | 포트폴리오용 수치가 대화·PR에 흩어져 사라지지 않게, 핸드북 metrics 절·PR 템플릿 `## 수치 변화`·개인 `metrics.md`로 남긴다. 공용 한 파일(충돌)·CI 자동 수집(보류)과 비교. 문서만 바꿈 | [결정](decisions/2026-12-05-수치-기록-규칙.md) · [수치 모아 보기](metrics.md) |

## 트러블슈팅

- [트러블슈팅 기록 목록](troubleshooting/README.md): 소급 13건(PR #14~#90)과 W0-08b 작업 중 기록 1건. PR #120 리뷰 반영은 [Jira 키와 표 칸](troubleshooting/2026-12-04-소급-기록-jira-키와-표-칸.md). JL15·JL16 테이블 PR의 rebase 충돌은 [OWNERSHIP 행 충돌](troubleshooting/2026-12-05-OWNERSHIP-JL15-행-충돌.md). 위 표의 기록 열에서 작업별로 연결했다.
- 2026-12-06 [프론트엔드 Tailwind 이관: 전역 CSS 레이어·클래스 병합·버튼 기본 모양](troubleshooting/2026-12-06-프론트엔드-Tailwind-레이어와-클래스-병합.md): 레이어 밖 CSS 가 유틸리티를 이김(처음 방식 버림), tailwind-merge 가 커스텀 토큰을 지움.
- 2026-12-06 [프론트엔드 분석 이관: 브리핑 링크 조회의 감시 시작 시점, node 테스트가 읽는 `.ts` 조건](troubleshooting/2026-12-06-프론트엔드-분석-이관-브리핑-링크와-테스트-import.md): 분리한 컴포넌트에서 `watch` 가 첫 값에 안 도는 문제(처음 방식 버림), `.ts` 로 옮긴 파일의 값 import 제약
- 2026-12-06 [프론트엔드 실험 이관: 수락 검사 값, 타입 단언·클래스 이어 붙이기·임의 값, hover/checked 순서](troubleshooting/2026-12-06-프론트엔드-실험-이관-규칙-위반-고친-것.md): 커밋 전에 방식을 바꾼 기록
- 2026-12-06 [프론트엔드 공고 이관: 라우트 정규식 역슬래시, 이벤트 단언, 모달 초기화 시점](troubleshooting/2026-12-06-프론트엔드-공고-이관-정규식-단언-초기화.md): 브라우저 확인 중 고친 1건과 커밋 전에 방식을 바꾼 2건
- 2026-12-06 [프론트엔드 홈·계정·일정 이관: 학습 단계 null 유지, 공통 카드 슬롯·기본 모양, 단언 없는 체크 칸, dev 서버 mock 상태](troubleshooting/2026-12-06-프론트엔드-홈-계정-일정-이관-고친-것.md): 커밋 전에 방식을 바꾼 4건
- 주요 주제: 행 잠금 순서와 경합, MySQL·H2 차이, 테스트 공유 컨텍스트(`csrf()`), 늦게 온 응답

[기술 의사결정](decisions/README.md) · [기능·코드 변경](changes/README.md) · [문제 해결](troubleshooting/README.md) · [인수인계](handoffs/README.md)
