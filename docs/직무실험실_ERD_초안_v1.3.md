# Fitroute ERD 초안 (명세서 v1.3 기준)

> 작성일: 2026-11-30 · 기준: 직무실험실_통합명세서_v1.3.md 16.1절·8절·9절·14절
> ERD 총괄: 유예린 · schema.sql·Mapper: 이인지 · 12/01 확정 (v1.3 승인), 12/02 회의에서 확인 · 아래 다이어그램은 노션·GitLab에서 Mermaid로 바로 그려진다.

---

## 한눈에 보기

필수 기능 기준 테이블 32개를 도메인 7개로 나눴다. 12/04에 JL11 팀 테이블 4개, 12/05에 JL15·JL16 테이블 3개를 ⑦에 더해 39개, 알림 notification(WD-01)을 ①에 더해 40개, 12/05에 JL19·JL20 지원·일정 테이블 2개를 ⑧에 더해 42개, 12/07에 경험→역량 추천 skill_tag_suggestion(WD-01)을 ④에 더해 43개였다. 그 뒤 추가된 테이블까지 합쳐 12/24 기준 `schema.sql`의 테이블은 55개이고, 아래 표에 모두 있다. 담당은 그 테이블을 주로 쓰는 API 담당이다(명세서 14절).

| 도메인 | 테이블 | 주 담당 |
|---|---|---|
| ① 회원 | users, user_profile, user_interest_role, notification, mentor_application(12/21), mail_request(12/22), signup_code(12/22), password_reset_token(12/22) | 이인지 |
| ② 직무·역량 사전 (공공데이터) | job_role, ncs_unit, competency, role_competency, baseline_job_ability, skill, skill_alias, job_role_external | 임주형 |
| ③ 경험·체크아웃 | experience, experience_competency, checkin | 이인지 |
| ④ 분석·AI | analysis_snapshot, analysis_score, analysis_evidence, ai_job, ai_result, ai_call_log, skill_tag_suggestion, app_setting(12/21) | 임주형(AI 작업), 이인지(skill_tag_suggestion) |
| ⑤ 실험·회고 | experiment_proposal, experiment, retrospective | 임주형 |
| ⑥ 공고 | job_posting, posting_requirement, scrap, live_scrap(12/22) | 이인지(등록·스크랩), 임주형(검색·추출·실시간 관심 공고) |
| ⑦ 커뮤니티·챌린지 | follow, post, post_like(12/15), post_scrap(12/15), post_report(12/15), comment, comment_report(12/21), challenge, participation, certification, team, team_member, team_share, peer_feedback, share_link, oauth_account, evidence_link | 이인지(커뮤니티·팀·공유·GitHub 테이블), 임주형(챌린지), 유예린(팀·공유·GitHub API·화면) |
| ⑧ 지원·일정 (12/05) | application, live_application(12/22), user_schedule, cover_letter(12/23) | 유예린(테이블·API·화면), 이인지(탈퇴 삭제·마감 D-1 알림·cover_letter) |

## 공통 규칙

- PK는 `bigint` 자동 증가. 모든 테이블에 `created_at`, 수정되는 테이블에는 `updated_at`을 둔다(다이어그램에서는 일부 생략).
- 상태·종류 값은 `varchar` + 값 목록(CHECK 또는 서버 검증)으로 둔다. 다이어그램의 따옴표 안이 허용 값이다. 12/03: 지금은 서버 검증만 두고, CHECK 추가는 WD-02에서 재검토한다.
- 문자셋은 `utf8mb4`. 비밀번호는 해시만 저장한다.
- 공공데이터 원천 테이블(ncs_unit, baseline_job_ability)은 읽기 전용으로 적재만 한다.
- 탈퇴 시 개인 기록(경험·체크아웃·분석·실험·회고·스크랩·지원 상태·내 일정)과 GitHub 연결 정보는 삭제하고 계정은 비활성화한다(명세서 16.4절). 게시글·댓글은 남기고 작성자를 '탈퇴한 사용자'로 표시한다(11/30 결정). users 행은 남으므로 author_id FK는 그대로 둔다.

---

## ① 회원

```mermaid
erDiagram
  users ||--|| user_profile : "프로필"
  users ||--o{ user_interest_role : "관심 직무"
  job_role ||--o{ user_interest_role : "선택됨"
  users ||--o{ notification : "받은 알림"
  users |o--o{ notification : "행위자(actor)"
  users ||--o{ password_reset_token : "재설정 링크"
  users ||--o{ mentor_application : "멘토 신청"
  users |o--o{ mentor_application : "검토한 운영자(reviewed_by)"
  users {
    bigint id PK
    varchar login_id UK "이메일, 예전 회원은 아이디"
    datetime email_verified_at "이메일 인증 가입 시각, 없으면 NULL"
    int password_version "바꿀 때마다 +1, 다른 세션 끊기"
    varchar password_hash
    varchar name "계정 관리용, 비공개. 12/23부터 새 회원은 빈 값"
    varchar nickname "공개용"
    varchar role "USER·MENTOR·ADMIN"
    varchar status "ACTIVE·WITHDRAWN"
    datetime created_at
  }
  password_reset_token {
    bigint id PK
    bigint user_id FK
    char token_hash UK "SHA-256"
    datetime expires_at "10분"
    datetime used_at
    datetime created_at
  }
  signup_code {
    bigint id PK
    char email_hash UK
    varchar code_hash "BCrypt"
    int attempts
    datetime expires_at "10분"
    datetime created_at
  }
  mail_request {
    bigint id PK
    varchar purpose "SIGNUP·RESET"
    char email_hash
    char client_hash
    datetime created_at "하루 지나면 삭제"
  }
  user_profile {
    bigint user_id PK, FK
    varchar learning_stage
    int weekly_minutes "가용 시간"
    varchar explore_goal "BROAD·COMPARE·PREPARE"
    varchar project_name "있을 때만"
    date project_end_date
    varchar current_role
  }
  user_interest_role {
    bigint user_id PK, FK
    bigint job_role_id PK, FK
  }
  notification {
    bigint id PK
    bigint user_id FK "받는 사람"
    varchar type "TEAM_FEEDBACK·FEEDBACK_ADOPTED·TEAM_JOINED·POST_COMMENT·COMMENT_REPLIED·FOLLOWED·AI_JOB_SUCCEEDED·AI_JOB_FAILED·DEADLINE_D1·MENTOR_ASSIGNED"
    varchar target_type "EXPERIENCE·POST·AI_JOB·POSTING·USER·TEAM·SCHEDULE"
    bigint target_id
    bigint actor_id FK "행위자, 없으면 NULL"
    varchar message "종류별 고정 문구, 닉네임 없음"
    datetime read_at "안 읽었으면 NULL"
    varchar dedupe_key UK "스케줄러 중복 방지, 이벤트 알림은 NULL"
    datetime created_at
  }
  mentor_application {
    bigint id PK
    bigint user_id FK "신청한 회원"
    varchar field
    varchar career
    varchar intro
    varchar status "PENDING·APPROVED·REJECTED, 서버 검사"
    bigint reviewed_by FK "NULL 허용, 검토한 운영자"
    datetime reviewed_at "NULL 허용"
    varchar reject_reason "NULL 허용"
    datetime created_at
  }
```

이메일 가입·비밀번호 찾기(12/22): [결정 기록](ares-0410/decisions/2026-12-22-WT-07-이메일-가입과-비밀번호-찾기.md). 운영 DB는 `backend/migrations/2026-12-22-email-signup-*.sql`. `signup_code`·`mail_request`는 계정이 생기기 전 기록이라 `users`와 연결하지 않고, 원래 값 대신 해시만 둔다. 탈퇴하면 `password_reset_token` 행을 지운다.

알림 notification(12/04, WD-01). 설계: [알림 기반 변경 기록](inji0212/changes/2026-12-04-WD-01-알림-기반.md). 운영 DB는 `backend/migrations/2026-12-06-notification.sql`.

- 각 기능이 커밋된 뒤(AFTER_COMMIT) 이벤트 리스너가 만든다. message에는 닉네임을 넣지 않고, 행위자 이름은 조회 때 users와 join한다.
- 회원 탈퇴는 받은 알림(user_id)을 지운다. 탈퇴자가 행위자인 알림(actor_id)은 남고 '탈퇴한 사용자'로 보인다.
- 값 목록 CHECK는 없고 서버 enum으로 검사한다.

멘토 신청 mentor_application(12/21, WT-07). 대기(PENDING) 신청은 회원당 하나인데, DB 유일 제약이 아니라 서버가 users 행을 잠그고 검사한다. 탈퇴하면 `WithdrawalService`가 내 신청 행을 지운다. 설계: [실시간 알림과 멘토 신청](inji0212/changes/2026-12-21-실시간-알림과-멘토-신청.md). 운영 DB는 `backend/migrations/2026-12-21-mentor-application.sql`.

## ② 직무·역량 사전 (공공데이터)

```mermaid
erDiagram
  job_role ||--o{ role_competency : "핵심 역량"
  competency ||--o{ role_competency : "여러 직무 연결"
  ncs_unit ||--o{ competency : "원천 능력단위"
  job_role ||--o{ baseline_job_ability : "행별 배정"
  competency ||--o{ skill : "기술"
  skill ||--o{ skill_alias : "별칭"
  job_role ||--o{ job_role_external : "커리어넷"
  job_role {
    bigint id PK
    varchar name UK "백엔드·프론트엔드·데이터·QA"
    varchar baseline_type "POSTING·NCS"
    text description
  }
  ncs_unit {
    bigint id PK
    varchar ncs_code UK
    varchar sub_class_name "세분류"
    varchar unit_name "능력단위명"
    text definition
    int level
    varchar version "최신 버전만 적재"
    date base_date
  }
  competency {
    bigint id PK
    bigint ncs_unit_id FK
    varchar display_name "화면 표현"
    varchar dictionary_version "v1 12/03 고정"
  }
  role_competency {
    bigint job_role_id PK, FK
    bigint competency_id PK, FK
  }
  baseline_job_ability {
    bigint id PK
    bigint job_role_id FK
    varchar occupation_name "구인 직종명"
    varchar unit_name "표준직무내용"
    varchar element_name "표준직무능력내용"
    varchar baseline_type "POSTING·NCS"
    varchar source
    date base_date
  }
  skill {
    bigint id PK
    bigint competency_id FK
    varchar name UK
  }
  skill_alias {
    bigint id PK
    bigint skill_id FK
    varchar alias UK
  }
  job_role_external {
    bigint id PK
    bigint job_role_id FK
    varchar provider "CAREERNET, external_code와 함께 UK"
    varchar external_code
    varchar job_name
    text summary
    datetime synced_at
  }
```

## ③ 경험·체크아웃

표 이름은 `checkin` 그대로이고 화면에서는 '체크아웃'이라고 부른다.

```mermaid
erDiagram
  users ||--o{ experience : "작성"
  experience ||--o{ experience_competency : "역량 태그"
  competency ||--o{ experience_competency : "태그됨"
  users ||--o{ checkin : "작성"
  experience ||--o{ checkin : "체크아웃"
  job_role ||--o{ checkin : "평가 직무"
  experience {
    bigint id PK
    bigint user_id FK
    date done_date "시작일"
    date end_date "종료일, NULL=하루 또는 진행 중"
    boolean ongoing "진행 중"
    varchar type "CLASS·ASSIGNMENT·PROJECT·SELF·INTERN·ACTIVITY·CONTEST·CERT·PARTTIME·OTHER"
    text task "내가 한 일"
    varchar output_link
    int revision "수정 시 증가"
    datetime created_at
  }
  experience_competency {
    bigint experience_id PK, FK
    bigint competency_id PK, FK
    int level "1 도움 받아 · 2 독립"
  }
  checkin {
    bigint id PK
    bigint user_id FK
    bigint experience_id FK
    bigint job_role_id FK "선택, NULL 허용"
    varchar reason "VOLUNTEER·ASSIGNED·REQUIRED·OTHER"
    int retry_intent "다시 하고 싶은 정도 1~5, NULL 허용"
    int immersion "몰입도 1~5, NULL 허용"
    varchar difficulty "어려웠던 이유"
    date done_date
  }
```

## ④ 분석·AI

```mermaid
erDiagram
  users ||--o{ analysis_snapshot : "분석"
  analysis_snapshot ||--o{ analysis_score : "직무별 점수"
  job_role ||--o{ analysis_score : "대상 직무"
  analysis_snapshot ||--o{ analysis_evidence : "근거 참조"
  users ||--o{ ai_job : "요청"
  analysis_snapshot ||--o{ ai_job : "입력"
  job_role ||--o{ ai_job : "실험 제안 대상 직무"
  job_posting ||--o{ ai_job : "추출 대상 공고"
  experience ||--o{ ai_job : "역량 추천 대상 경험(FK 없음, SKILL_TAG)"
  experiment ||--o{ ai_job : "회고 대상 실험(FK 없음, RETRO)"
  experience ||--o{ skill_tag_suggestion : "추천 받음"
  ai_job ||--o{ skill_tag_suggestion : "추천을 만든 작업"
  competency ||--o{ skill_tag_suggestion : "추천된 역량"
  ai_job ||--o| ai_result : "결과"
  ai_job ||--o{ ai_call_log : "호출 기록"
  analysis_snapshot {
    bigint id PK
    bigint user_id FK
    date period_start
    date period_end
    varchar explore_goal
    int input_revision
    varchar formula_version
    varchar dictionary_version
    varchar status "CURRENT·STALE·INVALIDATED"
    datetime created_at
  }
  analysis_score {
    bigint id PK
    bigint snapshot_id FK
    bigint job_role_id FK
    decimal experience_score "경험 근거 점수"
    decimal preference_score "다시 하고 싶은 정도"
    int evidence_count
    int preference_days
    varchar quadrant
    varchar hold_reason "판단 보류 이유"
  }
  analysis_evidence {
    bigint id PK
    bigint snapshot_id FK
    varchar source_type "EXPERIENCE·CHECKIN·RETRO"
    bigint source_id
    int source_revision
  }
  ai_job {
    bigint id PK
    bigint owner_id FK
    bigint snapshot_id FK "NULL 허용"
    bigint job_role_id FK "NULL 허용, EXPERIMENT"
    bigint posting_id FK "NULL 허용, EXTRACT"
    bigint experience_id "NULL 허용, SKILL_TAG 대상 경험, FK 없음, 인덱스 idx_ai_job_experience"
    bigint experiment_id "NULL 허용, RETRO 대상 실험, FK 없음"
    varchar feature "BRIEFING·EXPERIMENT·RETRO·EXTRACT·POSTING_HELPER·COVER_DRAFT·COVER_REVIEW·SKILL_TAG"
    varchar status "PENDING·RUNNING·SUCCEEDED·FAILED"
    varchar input_hash
    varchar prompt_version
    varchar model
    varchar idempotency_key UK
    datetime created_at
  }
  ai_result {
    bigint id PK
    bigint ai_job_id FK, UK
    json body
    boolean validated
  }
  ai_call_log {
    bigint id PK
    bigint ai_job_id FK
    int token_usage
    int latency_ms
    varchar validation_error "근거 ID·시간 위반, AI 평가 집계용"
  }
  skill_tag_suggestion {
    bigint id PK
    bigint experience_id FK
    bigint ai_job_id FK
    bigint competency_id FK
    int experience_revision "추천을 만든 때 모델이 읽은 경험 revision"
    int suggestion_rank "추천 순서 1~3 (예약어 rank 를 피한 이름)"
    int suggested_level "1·2, 서버 검사"
    varchar reason "NULL 허용, 200자"
    varchar decision "PENDING·ACCEPTED·REJECTED, 서버 검사"
    datetime decided_at "NULL 허용"
    datetime created_at
  }
  app_setting {
    varchar setting_key PK "지금은 assistant.enabled 하나"
    varchar setting_value "true·false"
    datetime updated_at
    bigint updated_by "NULL 허용, 바꾼 운영자 번호(FK 없음)"
  }
```

경험→역량 추천 skill_tag_suggestion(12/07, WD-01). AI 작업(`SKILL_TAG`)이 만든 추천을 PENDING으로 저장하고 사람이 수락(경험에 역량 태그 추가)·거절한다. `decision`·`suggested_level` 값 목록은 DB CHECK 없이 서버가 검사한다. `ai_job.experience_id`는 `posting_id`처럼 대상을 가리키지만 FK는 두지 않고, 경험을 지울 때 서버가 추천과 작업의 결과·호출 기록을 지우고 `SKILL_TAG` 작업 행은 `experience_id`만 NULL로 남긴다(하루 한도 계산 유지). 설계: [역량 추천 변경 기록](inji0212/changes/2026-12-07-WD-01-역량-추천.md). 운영 DB는 `backend/migrations/2026-12-07-skill-tag-suggestion.sql`.

운영자 설정 app_setting(12/21). 설정 하나가 한 행인 키-값 표이고, 지금은 AI 도우미(챗봇) 운영자 스위치 `assistant.enabled`만 쓴다. 행이 없으면 서버가 OFF로 본다. 스위치가 켜져도 `AI_API_KEY`가 있고 환경 차단막(`AI_ASSISTANT_ENABLED`)이 false가 아니어야 도우미가 열린다(`AssistantSettingService`). `updated_by`는 users를 가리키지만 FK가 없고, 탈퇴해도 행을 바꾸지 않는다. 변경 기록: [챗봇 1단계 서비스 적용](juhyung1/changes/2026-12-21-챗봇-1단계-서비스-적용.md). 운영 DB는 `backend/migrations/2026-12-21-app-setting.sql`.

## ⑤ 실험·회고

```mermaid
erDiagram
  ai_job ||--o{ experiment_proposal : "AI 제안"
  users ||--o{ experiment_proposal : "받음"
  job_role ||--o{ experiment_proposal : "제안 대상 직무"
  experiment_proposal ||--o| experiment : "수락"
  users ||--o{ experiment : "소유"
  job_role ||--o{ experiment : "목표 직무"
  analysis_snapshot ||--o{ experiment : "시작 전·회고 후"
  experiment ||--o| retrospective : "회고"
  experiment_proposal {
    bigint id PK
    bigint ai_job_id FK
    bigint user_id FK
    bigint job_role_id FK
    text task
    int budget_minutes
    varchar expected_output
    varchar criterion "완료 조건"
    text retro_question
  }
  experiment {
    bigint id PK
    bigint owner_id FK
    bigint proposal_id FK, UK "NULL이면 직접 작성, 중복 수락 방지"
    bigint job_role_id FK
    text task
    int budget_minutes
    varchar expected_output
    varchar criterion
    varchar status "PLANNED·IN_PROGRESS·COMPLETED·STOPPED"
    bigint before_snapshot_id FK "시작 전 분석"
    bigint after_snapshot_id FK "회고 후 분석, JL10 비교"
    varchar stop_reason
  }
  retrospective {
    bigint id PK
    bigint experiment_id FK, UK
    text actual "실제 수행"
    varchar output_link
    varchar difficulty
    int retry_intent "1~5, NULL 허용"
    datetime created_at
  }
```

## ⑥ 공고

```mermaid
erDiagram
  job_role ||--o{ job_posting : "직무"
  users ||--o{ job_posting : "운영자 등록 JL18"
  job_posting ||--o{ posting_requirement : "요구 역량"
  competency ||--o{ posting_requirement : "매칭"
  skill ||--o{ posting_requirement : "기술"
  users ||--o{ scrap : "찜"
  job_posting ||--o{ scrap : "찜됨"
  job_posting {
    bigint id PK
    varchar provider "ALIO·MANUAL"
    varchar external_id "provider와 함께 UK"
    varchar title
    varchar company
    bigint job_role_id FK
    varchar career_condition "NEWCOMER·EXPERIENCED·ANY"
    varchar source_url
    longtext body "공고 원문 (추출 입력)"
    varchar ncs_codes
    date published_at
    date expires_at
    datetime collected_at
    varchar content_hash
    varchar eval_split "TUNE·EVAL·NONE, NOT NULL 기본 NONE"
    bigint registered_by FK "MANUAL일 때 운영자"
  }
  posting_requirement {
    bigint id PK
    bigint posting_id FK
    bigint competency_id FK
    bigint skill_id FK
    varchar requirement_type "REQUIRED·PREFERRED·UNSPECIFIED"
    text quote "원문 문장"
    int quote_start "원문 내 인용 시작 위치"
    int quote_end "원문 내 인용 끝 위치"
    varchar extracted_by "AI·HUMAN"
    varchar review_status "PENDING·APPROVED·EDITED·EXCLUDED"
  }
  scrap {
    bigint id PK
    bigint user_id FK
    bigint posting_id FK
    varchar title_snapshot "저장할 때의 스냅샷"
    varchar company_snapshot "저장할 때의 스냅샷"
    date expires_at_snapshot "저장할 때의 스냅샷, NULL 허용. 12/23부터 화면은 읽지 않음"
    varchar reason "저장 이유"
    text note
    datetime saved_at
  }
  users ||--o{ live_scrap : "실시간 공고 찜"
  live_scrap {
    bigint id PK
    bigint user_id FK "UK (user_id, live_posting_id)"
    bigint live_posting_id "공공데이터 공고 번호(FK 없음)"
    varchar title "저장할 때의 복사"
    varchar company "저장할 때의 복사"
    date expires_at "NULL 허용"
    mediumtext snapshot "상세 전체(JSON)"
    varchar reason "저장 이유"
    text note
    datetime saved_at
    datetime updated_at
  }
```

## ⑦ 커뮤니티·챌린지

```mermaid
erDiagram
  users ||--o{ follow : "팔로워·팔로잉"
  users ||--o{ post : "작성"
  job_role ||--o{ post : "직무별 후기"
  experiment ||--o{ post : "회고에서 공유"
  post ||--o{ post_like : "좋아요"
  users ||--o{ post_like : "누름"
  post ||--o{ post_scrap : "스크랩"
  users ||--o{ post_scrap : "스크랩함"
  post ||--o{ post_report : "신고(FK 없음)"
  users ||--o{ post_report : "신고함"
  post ||--o{ comment : "댓글"
  users ||--o{ comment : "작성"
  comment ||--o{ comment : "답글"
  comment ||--o{ comment_report : "신고"
  users ||--o{ challenge : "운영자 등록"
  job_role ||--o{ challenge : "목표 직무"
  challenge ||--o{ participation : "참여"
  users ||--o{ participation : "참여함"
  participation ||--o{ certification : "인증"
  users ||--o{ team : "팀 만든 사람"
  team ||--o{ team_member : "팀원"
  users ||--o| team_member : "1인 1팀"
  team ||--o{ team_share : "공유"
  experience ||--o{ team_share : "팀에 공유"
  experience ||--o{ peer_feedback : "피드백 받음"
  team ||--o{ peer_feedback : "어느 팀에서"
  users ||--o{ peer_feedback : "피드백 작성"
  users ||--o{ share_link : "공유한 사람"
  analysis_snapshot ||--o{ share_link : "공유하는 분석"
  job_role ||--o{ share_link : "분석 안의 직무"
  users ||--o| oauth_account : "GitHub 1개 연결"
  experience ||--o{ evidence_link : "작업 근거"
  users ||--o{ evidence_link : "주인"
  follow {
    bigint follower_id PK, FK
    bigint followee_id PK, FK
    datetime created_at
  }
  post {
    bigint id PK
    bigint author_id FK
    varchar board_type "REVIEW·MENTOR_QA·FREE"
    bigint job_role_id FK "REVIEW면 필수"
    bigint experiment_id FK "NULL 허용"
    varchar title
    text body
    boolean anonymous
    varchar visibility
    datetime created_at
    datetime pinned_at "NULL 허용, 운영자 상단 고정 시각(12/21)"
  }
  post_like {
    bigint post_id PK, FK
    bigint user_id PK, FK
    datetime created_at
  }
  post_scrap {
    bigint post_id PK, FK
    bigint user_id PK, FK
    datetime created_at
  }
  post_report {
    bigint id PK
    bigint post_id "FK 없음: 글이 지워져도 기록을 남긴다. UK (post_id, reporter_id)"
    bigint reporter_id FK
    varchar reason "사유 코드, 서버 검사"
    varchar memo "NULL 허용"
    datetime created_at
    bigint target_author_id "NULL 허용, 신고당한 글쓴이 번호(FK 없음). 글이 지워져도 남는다"
  }
  comment {
    bigint id PK
    bigint post_id FK
    bigint author_id FK
    bigint parent_id FK "NULL 허용, 답글이면 원댓글(1단계, 12/21)"
    text body
    bigint reply_to_user_id "NULL 허용, 답글에 단 답글의 상대 회원(FK 없음, 12/22)"
    datetime deleted_at "NULL 허용, 답글이 남은 원댓글을 지운 시각(자리만 남김)"
    datetime created_at
  }
  comment_report {
    bigint id PK
    bigint comment_id "FK 없음: 댓글이 지워져도 기록을 남긴다"
    bigint reporter_id FK
    bigint target_author_id "NULL 허용, 신고당한 글쓴이 번호(FK 없음). 댓글이 지워져도 남는다"
    varchar reason
    varchar memo
    datetime created_at
  }
  challenge {
    bigint id PK
    bigint job_role_id FK
    varchar title
    text description
    varchar image_path "서버가 새 파일명"
    date start_date
    date end_date
    int target_count
    boolean deleted
    bigint created_by FK
  }
  participation {
    bigint id PK
    bigint challenge_id FK
    bigint user_id FK
    varchar status
    datetime joined_at
  }
  certification {
    bigint id PK
    bigint participation_id FK
    varchar activity_type "CHECKIN·EXPERIMENT"
    bigint activity_id
    datetime created_at
  }
  team {
    bigint id PK
    varchar name "1~30자"
    varchar invite_code UK "8자, 헷갈리는 글자 제외"
    bigint created_by FK
    datetime created_at
  }
  team_member {
    bigint team_id PK, FK
    bigint user_id PK, FK, UK "1인 1팀"
    datetime joined_at
  }
  team_share {
    bigint team_id PK, FK
    bigint experience_id PK, FK
    datetime shared_at
  }
  peer_feedback {
    bigint id PK
    bigint experience_id FK "인덱스"
    bigint team_id FK
    bigint author_id FK
    varchar body "1~500자"
    boolean adopted "기본 false"
    int experience_revision "쓸 때의 경험 revision"
    datetime created_at
    datetime adopted_at "NULL 허용"
    datetime updated_at "NULL 허용, 작성자가 고친 시각 (12/21)"
  }
  share_link {
    bigint id PK
    bigint owner_id FK "인덱스 (owner_id, created_at)"
    bigint snapshot_id FK
    bigint job_role_id FK
    boolean include_experiences "기본 false"
    boolean show_nickname "기본 false"
    char token_hash UK "SHA-256 16진수 64자, 원문은 저장 안 함"
    datetime expires_at
    datetime revoked_at "NULL이면 회수 안 됨"
    int view_count "기본 0"
    datetime last_viewed_at "NULL 허용"
    datetime created_at
  }
  oauth_account {
    bigint id PK
    bigint user_id FK, UK "1인 1계정"
    varchar provider "GITHUB"
    varchar provider_user_id "GitHub 숫자 id"
    varchar provider_login "표시용 이름"
    datetime connected_at
  }
  evidence_link {
    bigint id PK
    bigint experience_id FK "UK (experience_id, url)"
    bigint user_id FK
    varchar kind "REPO, PR"
    varchar url "정규화한 URL"
    varchar owner "저장소 소유자"
    varchar repo "저장소 이름"
    int pr_number "PR일 때만, NULL 허용"
    datetime created_at
  }
```

글 참여 post_like·post_scrap·post_report 3개(12/15, WT-07). 설계: [커뮤니티 조회수·좋아요·스크랩·신고](inji0212/changes/2026-12-15-커뮤니티-조회수-좋아요-스크랩-신고.md). 운영 DB는 `backend/migrations/2026-12-15-community-engagement.sql`, 신고의 글 FK 제거와 `target_author_id` 추가는 `2026-12-21-report-keep-after-delete.sql`·`2026-12-21-report-target-author.sql`.

- post_like·post_scrap은 (글, 회원) 한 쌍이 한 행이고, 다시 누르면 행을 지운다. 좋아요 수는 행을 세어 구한다. 공고를 담는 scrap과 post_scrap은 다른 표다.
- post_report는 한 사람이 같은 글을 한 번만 신고하게 하고, 기록만 하며 글을 숨기지 않는다. comment_report처럼 post_id와 target_author_id에 FK가 없다.
- 글을 지우면 `PostService.delete`가 post_like·post_scrap을 먼저 지우고, 신고 기록(post_report·comment_report)은 남긴다.
- 회원 탈퇴(`WithdrawalService`)는 post_like·post_scrap·post_report 행을 지우지 않는다. users 행이 남아 FK는 깨지지 않는다.

JL11 팀 테이블 4개(12/04, WD-01). 설계: [JL11 팀 초대·작업 피드백 설계](ares-0410/decisions/2026-12-04-JL11-팀-초대-피드백-설계.md). 운영 DB는 `backend/migrations/2026-12-04-jl11-team-tables.sql`.

- team_member.user_id는 유일해서 한 사용자는 한 팀에만 들어간다. team_share의 PK(team_id, experience_id)는 같은 경험을 같은 팀에 두 번 공유하지 못하게 한다.
- 경험을 지우면 그 경험의 team_share·peer_feedback을 먼저 지운다. 회원 탈퇴도 같다(내 경험에 달린 것, team_member 행). 남의 경험에 쓴 피드백과 내가 만든 team은 남기고, 작성자는 users 행이 남아 '탈퇴한 사용자'로 보인다.
- 값 목록 CHECK는 없고 길이·형식은 서버가 검사한다.

JL15 share_link, JL16 oauth_account·evidence_link 3개(12/05, WD-01). 설계: [JL15·JL16 설계](ares-0410/decisions/2026-12-04-JL15-JL16-설계.md). 운영 DB는 `backend/migrations/2026-12-05-jl15-jl16-tables.sql`.

- share_link.token_hash만 저장한다. 토큰 원문은 만들 때 한 번만 보이고 서버에 남지 않는다. 경험을 지워도 share_link는 남고(분석을 가리킴), 회원 탈퇴 때 지운다.
- oauth_account에는 토큰 칸이 없다(토큰을 저장하지 않기로 했다). user_id가 유일해서 한 회원에 GitHub 계정 하나, (provider, provider_user_id)가 유일해서 한 GitHub 계정은 한 회원에만 연결된다.
- evidence_link의 (experience_id, url)이 유일해서 같은 링크를 한 경험에 두 번 붙이지 못한다. 경험을 지우면 evidence_link를 먼저 지운다. 탈퇴는 share_link, evidence_link, oauth_account를 지운다.
- 값 목록 CHECK는 없고 길이·형식은 서버가 검사한다.

---

## ⑧ 지원·일정 (12/05)

JL19 지원 상태 관리와 JL20 내 일정용 테이블 2개로 시작했고, 12/22에 실시간 공고용 live_application을 더했다. 12/04 이인지 제안·유예린 결정으로 추가한 새 기능이고, 12/05에 `schema.sql`과 운영 DB용 `backend/migrations/2026-12-05-application-user-schedule.sql`로 만들었다(WD-03). 변경 기록은 [지원·일정 테이블](ares-0410/changes/2026-12-05-application-user-schedule-테이블.md).

```mermaid
erDiagram
  users ||--o{ application : "내 지원 상태"
  job_posting ||--o{ application : "지원 대상 공고"
  users ||--o{ live_application : "실시간 공고 지원 상태 (12/22)"
  users ||--o{ user_schedule : "내 일정"
  users ||--o{ cover_letter : "저장한 자소서 (12/23)"
  job_posting ||--o{ cover_letter : "자소서를 쓴 공고"
  job_posting |o--o{ user_schedule : "연결한 공고 (선택)"
  application {
    bigint id PK
    bigint user_id FK "UK (user_id, posting_id)"
    bigint posting_id FK
    varchar status "PLANNED·APPLIED·INTERVIEW·OFFER·REJECTED, 서버 검사"
    varchar memo "500자, NULL 허용"
    datetime applied_at "NULL 허용"
    datetime created_at
    datetime updated_at
  }
  live_application {
    bigint id PK
    bigint user_id FK "UK (user_id, live_posting_id)"
    bigint live_posting_id "공공데이터 공고 번호(FK 없음)"
    varchar title "처음 남길 때의 복사"
    varchar company "처음 남길 때의 복사"
    date expires_at "NULL 허용"
    mediumtext snapshot "상세 전체(JSON)"
    varchar status "application과 같음"
    varchar memo "500자, NULL 허용"
    datetime applied_at "NULL 허용"
    datetime created_at
    datetime updated_at
  }
  cover_letter {
    bigint id PK
    bigint user_id FK "UK (user_id, posting_id)"
    bigint posting_id FK
    mediumtext questions "문항 1~3개 JSON 배열"
    varchar excluded_experience_ids "쉼표로 이은 경험 id, NULL 허용"
    boolean finished "최종본 여부"
    bigint version "처음 저장 시각(ms)에서 저장마다 +1, 덮어쓰기 방지"
    datetime created_at
    datetime updated_at
  }
  user_schedule {
    bigint id PK
    bigint user_id FK
    bigint posting_id FK "NULL 허용"
    bigint live_posting_id "실시간 공고에 연결한 일정만, NULL 허용 (12/22)"
    varchar type "DEADLINE·INTERVIEW·ETC, 서버 검사"
    varchar title "100자"
    date schedule_date "NOT NULL"
    time schedule_time "NULL 허용"
    varchar memo "500자, NULL 허용"
    datetime created_at
    datetime updated_at
  }
```

- application은 (user_id, posting_id)가 유일해서 한 사람이 한 공고에 지원 상태 1건만 가진다(`PUT`으로 만들고 바꾼다). status는 DB CHECK 없이 서버가 검사한다. applied_at은 사용자가 보낸 지원일(날짜)만 저장한다. 서버가 대신 채우지 않고, PLANNED에는 지원일을 둘 수 없다.
- live_application(12/22)은 (user_id, live_posting_id)가 유일하고 상태·메모·지원일 규칙이 application과 같다. 실시간 공고는 job_posting에 없고 마감되면 공공데이터 목록에서 빠져서, 서버가 처음 남길 때의 내용을 복사해 둔다. 마이그레이션은 `backend/migrations/2026-12-22-z-live-application.sql`(표 추가만)이다.
- cover_letter(12/23)는 한 사람이 한 공고에 1건이다. 문항은 늘 통째로 읽고 써서 표를 나누지 않고 JSON 글자로 둔다. 공고 FK는 ON DELETE가 없고 탈퇴하면 `WithdrawalService`가 지운다. 마이그레이션은 `backend/migrations/2026-12-23-cover-letter.sql`(표 추가만)이다.
- user_schedule은 INDEX(user_id, schedule_date)로 내 일정을 날짜 범위로 빠르게 읽고, INDEX(schedule_date)로 날짜별 알림 대상을 찾는다. type은 DB CHECK 없이 서버가 검사한다. posting_id는 일정에 공고를 연결할 때만 채운다.
- 공고 FK(application.posting_id, user_schedule.posting_id)는 scrap과 같이 ON DELETE 없이 둔다. 지원 상태나 일정이 연결된 공고는 지울 수 없고, 운영자 공고 삭제(`AdminPostingService.delete`)가 그 FK 오류를 409 `POSTING_IN_USE`로 바꿔 답한다(테스트로 확인). 일정을 남기고 posting_id만 NULL로 바꾸는 방식은 쓰지 않았다(비교는 변경 기록).
- 탈퇴하면 `WithdrawalService`가 내 application·user_schedule 행을 지운다(12/05 구현). live_application 행도 지운다(12/22). 마감 D-1 알림(같은 알림을 두 번 보내지 않는 dedupe 포함)은 이인지 담당이고 아직 없다. 이 문서는 알림 테이블을 정의하지 않는다.

---

## 주요 제약

| 테이블 | 제약 | 이유 |
|---|---|---|
| users | login_id 유일 | 중복 가입 방지 |
| user_interest_role, role_competency, experience_competency | 두 키 묶음이 PK | 같은 연결 중복 방지 |
| skill_alias | alias 유일 | 'Spring Boot / 스프링'을 한 기술로 정규화 |
| job_role | name 유일 | 같은 직무 중복 방지 (12/03 코드에 맞춤) |
| ncs_unit | ncs_code 유일 | 같은 능력단위 중복 적재 방지 (12/03 코드에 맞춤) |
| job_role_external | (provider, external_code) 유일 | 같은 커리어넷 직업 중복 저장 방지 (12/03 코드에 맞춤) |
| experiment | proposal_id 유일 (NULL 제외) | 수락 버튼을 연속 눌러도 실험 1건만 생성 |
| retrospective, ai_result | experiment_id, ai_job_id 유일 | 1:1 |
| ai_job | idempotency_key 유일 | 같은 AI 요청 중복 방지 |
| job_posting | (provider, external_id) 유일 | 같은 공고 중복 집계 방지 |
| scrap | (user_id, posting_id) 유일 | 같은 공고 중복 찜 방지 |
| follow | (follower_id, followee_id) PK, follower_id ≠ followee_id | 중복·자기 팔로우 방지 |
| participation | (challenge_id, user_id) 유일 | 중복 참여 방지 |
| certification | (participation_id, activity_type, activity_id) 유일 | 같은 활동 중복 집계 방지 |
| post | board_type = REVIEW이면 job_role_id 필수 | 직무별 후기(자율 프로젝트 '리뷰') |
| post_like, post_scrap | (post_id, user_id) PK | 한 글에 좋아요·스크랩은 한 사람이 한 번 (12/15) |
| post_report | (post_id, reporter_id) 유일 | 같은 글 중복 신고 방지 (12/15) |
| comment_report | (comment_id, reporter_id) 유일 | 같은 댓글 중복 신고 방지 (12/21) |
| app_setting | setting_key PK | 설정 하나에 한 행 (12/21) |
| team | invite_code 유일 | 같은 초대 코드로 다른 팀에 들어가지 않게 (12/04) |
| team_member | (team_id, user_id) PK, user_id 유일 | 1인 1팀 (12/04) |
| team_share | (team_id, experience_id) PK | 같은 경험을 같은 팀에 중복 공유 방지 (12/04) |
| share_link | token_hash 유일, (owner_id, created_at) 인덱스 | 해시로 링크를 찾고 내 공유 목록을 빠르게 (12/05) |
| oauth_account | user_id 유일, (provider, provider_user_id) 유일 | 1인 1계정, 한 GitHub 계정은 한 회원 (12/05) |
| evidence_link | (experience_id, url) 유일 | 같은 경험에 같은 링크 중복 방지 (12/05) |
| notification | dedupe_key 유일(NULL 허용), (user_id, created_at)·(user_id, read_at) 인덱스 | 스케줄러 알림 중복 방지, 내 알림 목록·안 읽은 수를 빠르게 (12/04) |
| skill_tag_suggestion | (ai_job_id, competency_id) 유일, experience_id 인덱스 | 한 작업이 같은 역량을 두 번 추천하지 않게, 경험의 추천을 빠르게 (12/07) |
| application | (user_id, posting_id) 유일 | 한 공고에 지원 상태 1건 (12/05) |
| live_application | (user_id, live_posting_id) 유일 | 한 실시간 공고에 지원 상태 1건 (12/22) |
| user_schedule | (user_id, schedule_date) 인덱스, schedule_date 인덱스 | 내 일정 범위 조회와 날짜별 알림 대상 조회 (12/05) |

## 명세서 16.1과 달라진 점 (12/01 승인)

| 추가·변경 | 이유 |
|---|---|
| user_interest_role 추가 | 프로필의 '관심 직무'를 여러 개 고를 수 있게 분리 |
| job_role_external 추가 | 커리어넷 직업 정보를 팀 직무와 따로 저장(명세서 12절 '별도 테이블') |
| experiment_proposal 분리 | AI 제안과 수락한 계획을 구분해 저장(명세서 11절) |
| ai_job.snapshot_id 추가 | 어떤 분석 결과로 브리핑을 만들었는지 추적 |
| job_posting.eval_split 추가 | 공고 40건을 조정용 20·평가용 20으로 나눔(JL05 결정) |
| posting_requirement.extracted_by 추가 | AI 추출과 사람 정답을 구분(AI 평가) |
| post.experiment_id 추가 | 회고 → 후기 공유 연결 |
| analysis_snapshot.stale → status (CURRENT·STALE·INVALIDATED) | 수정된 근거(STALE)와 삭제된 근거(INVALIDATED)를 구분 (11/30 반영) |
| ai_job.status = PENDING·RUNNING·SUCCEEDED·FAILED | 명세서 16.3과 맞춤, 처리 중 상태 추가 (11/30 반영) |
| experiment.status DONE → COMPLETED | 명세서 16.3과 맞춤 (11/30 반영) |
| posting_requirement.quote_start·quote_end 추가 | 명세서 16.1의 span, 인용 위치 검증용 (11/30 반영) |
| checkin.retry_intent·immersion, retrospective.retry_intent = 1~5 | 선호 점수 산식(명세서 10절)과 맞춤 (11/30 반영) |
| job_posting.career_condition = NEWCOMER·EXPERIENCED·ANY | JL03 경력 필터용, 공고 등록 시 값 고정 (11/30 반영) |
| ERD 총괄 = 유예린 | schema.sql 작성·Mapper는 이인지 그대로 (11/30 반영) |
| ERD v1.3 승인 (12/01) | 총괄 유예린, schema.sql·Mapper 이인지. 팀 사전 합의, 12/02 회의에서 확인 |
| ai_job.job_role_id·posting_id FK 추가 | 실험 제안의 대상 직무, 공고 추출의 대상 공고 (12/03 W0-08b, 코드에 맞춤) |
| job_posting.body 추가 | 공고 원문. 요구 역량 추출 입력이고 인용 위치(quote_start·quote_end)의 기준 (12/03 W0-08b, 코드에 맞춤) |
| job_posting.eval_split = NOT NULL, 기본 NONE | NULL과 NONE이 섞이지 않게 하나로 (12/03 W0-08b, 유예린 결정. 운영 DB는 `backend/migrations/2026-12-03-eval-split-not-null.sql`) |
| scrap.title_snapshot·company_snapshot·expires_at_snapshot 추가 | 공고가 바뀌거나 지워져도 저장할 때의 제목·회사를 보여 줌 (12/03 W0-08b, 코드에 맞춤). 마감일은 12/23부터 `job_posting`의 지금 값을 읽고, `expires_at_snapshot` 칸은 다음 배포에서 지울 후보 |
| job_role.name, ncs_unit.ncs_code, job_role_external (provider, external_code) 유일 | 코드에 있던 UNIQUE를 ERD에 표시 (12/03 W0-08b) |
| retrospective.retry_intent = 1~5, NULL 허용 | checkin과 같은 표기로 (12/03 W0-08b, 코드에 맞춤) |
| 값 목록 CHECK | 서버 검증 유지, WD-02에서 재검토 (12/03 W0-08b, 유예린 결정) |
| JL11 team·team_member·team_share·peer_feedback 4개 추가 (WD-01) | 팀 초대·작업 피드백. 설계는 [JL11 설계 4.1](ares-0410/decisions/2026-12-04-JL11-팀-초대-피드백-설계.md). team_invite는 team.invite_code로 합치고, team_share를 새로 두고, peer_feedback.team_id에 FK를 단다. team_member.user_id는 유일(1인 1팀). 운영 DB는 `backend/migrations/2026-12-04-jl11-team-tables.sql` (12/04) |
| JL15 share_link, JL16 oauth_account·evidence_link 3개 추가 (WD-01) | 멘토 읽기 전용 공유와 GitHub 연결. 설계는 [JL15·JL16 설계 2.5·3.7](ares-0410/decisions/2026-12-04-JL15-JL16-설계.md). share_link는 token_hash(SHA-256)만 저장하고, oauth_account에는 토큰 칸이 없다. 운영 DB는 `backend/migrations/2026-12-05-jl15-jl16-tables.sql`. 12/05 |
| 멘토 신청 mentor_application 추가 (WT-07) | 회원이 분야·경력·소개로 멘토를 신청하고 운영자가 승인·반려한다. 상태 `PENDING`·`APPROVED`·`REJECTED`(서버 검사, CHECK 없음), `reviewed_by`·`reviewed_at`·`reject_reason`. 운영 DB는 `backend/migrations/2026-12-21-mentor-application.sql`. 변경 기록은 [실시간 알림과 멘토 신청](inji0212/changes/2026-12-21-실시간-알림과-멘토-신청.md) (12/21) |
| 알림 notification 추가 (WD-01) | 피드백·팀 합류·댓글·팔로우·AI 작업 완료 알림. 이벤트 리스너가 커밋 뒤에 만든다. dedupe_key는 마감 D-1 스케줄러 중복 방지용. 운영 DB는 `backend/migrations/2026-12-06-notification.sql`. 변경 기록은 [알림 기반](inji0212/changes/2026-12-04-WD-01-알림-기반.md) (12/04) |
| skill_tag_suggestion 추가, ai_job.experience_id 추가 (WD-01) | 경험→역량 추천(B1)을 저장하고 수락·거절을 기록한다. experience_id는 FK 없이 SKILL_TAG 작업의 대상 경험을 가리킨다. 변경 기록은 [역량 추천](inji0212/changes/2026-12-07-WD-01-역량-추천.md), 운영 DB는 `backend/migrations/2026-12-07-skill-tag-suggestion.sql` (12/07) |
| ai_job.experiment_id 추가 (WD-01) | 알림에서 AI 화면(RETRO)으로 이동하려고 RETRO 작업의 대상 실험을 담는다. experience_id처럼 FK는 없다. 12/07 이전 RETRO 행은 NULL. 운영 DB는 `backend/migrations/2026-12-07-ai-job-experiment-id.sql` (12/07) |
| JL19 application, JL20 user_schedule 2개 추가 (WD-03) | 지원 상태 관리와 내 일정. ⑧에 그렸고 12/05에 만들었다. status·type은 DB CHECK 없이 서버가 검사한다. 공고 FK는 ON DELETE 없음. 탈퇴 삭제는 12/05에 구현(`WithdrawalService`), 마감 D-1 알림은 이인지 담당. 운영 DB는 `backend/migrations/2026-12-05-application-user-schedule.sql`. 12/04 이인지 제안·유예린 결정 |
| peer_feedback.updated_at 추가 (12/21 QA, WT-07) | 피드백 수정. 작성자가 글을 고친 시각이고 고친 적 없으면 NULL이다. 화면은 값이 있으면 "(수정됨)"을 붙인다. 운영 DB는 `backend/migrations/2026-12-21-peer-feedback-updated-at.sql`. 변경 기록은 [피드백 수정](juhyung1/changes/2026-12-21-피드백-수정.md) |

## 여유 시 테이블 (지금은 만들지 않음)

| 기능 | 테이블 |
|---|---|
| JL11 팀 초대·작업 피드백 | ~~team, team_member, team_invite, peer_feedback~~ → 12/04 반영: team, team_member, team_share, peer_feedback (team_invite는 team.invite_code로 합침, team_share 추가). ⑦ 커뮤니티에 있다 |
| JL13 연속 기록·배지 | badge, user_badge |
| JL15 멘토 읽기 전용 공유 | ~~share_link~~ → 12/05 반영 (⑦ 커뮤니티에 있다) |
| JL16 GitHub 계정 연결 | ~~oauth_account, evidence_link~~ → 12/05 반영 (⑦ 커뮤니티에 있다) |
| JL17 역할 희망 카드 | role_card |
| JL19 지원 상태 관리, JL20 내 일정 | ~~application, user_schedule~~ → 12/05 반영 (⑧ 지원·일정에 있다) |

## 12/02~03에 함께 확인할 것 (명세서 14절 접점)

| 접점 | 관련 테이블 | 확인할 것 |
|---|---|---|
| 체크아웃 → 점수 계산 | checkin, experience_competency | 칸 이름 (척도는 1~5로 확정, 11/30) |
| 분석·AI 결과 → 화면 | analysis_score, analysis_evidence, ai_result | 응답 JSON 형식 |
| 회고 → 후기 공유 | retrospective, post | 회고 중 후기로 복사할 칸 |

- 확정 (12/01): 공고 40건 CSV 머리글은 `job_posting`·`posting_requirement` 칸 이름 그대로 쓴다. 적재는 `schema.sql` insert (11/30).
