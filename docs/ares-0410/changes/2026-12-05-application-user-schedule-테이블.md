# 지원 상태·내 일정 테이블 (application, user_schedule)

- 기록 주체: ares-0410 (유예린) · 날짜: 2026-12-05 (12/05 착수 작업, 구현·검증은 12/04에 끝냈다) · WBS: WD-03 · 요구사항: JL19·JL20
- 이 변경은 **테이블과 운영 DB 마이그레이션만** 만든다. API·Mapper·화면은 없고 WD-04(JL19)·WD-05(JL20)에서 붙인다. 탈퇴 삭제와 마감 D-1 알림은 이인지 담당이라 건드리지 않았다.
- 설계 바탕: [ERD 초안 ⑧](../../직무실험실_ERD_초안_v1.3.md) (12/04 이인지 제안·유예린 결정으로 그린 계획). 이 기록은 그 계획을 실제 테이블로 옮기며 남아 있던 미확인 한 가지(공고가 지워질 때)를 정한 내용이다.

## 변경 전후

| 대상 | 전 | 후 |
|---|---|---|
| `schema.sql` | `application`·`user_schedule` 없음 (ERD ⑧에만 계획) | 두 테이블과 `user_schedule` 인덱스 2개를 파일 끝(알림 뒤)에 추가 |
| 운영 DB용 SQL | 없음 | `backend/migrations/2026-12-05-application-user-schedule.sql` (한 번만 실행, 멱등하지 않음 — 파일 머리말에 적음) |
| ERD ⑧ | "계획", 개수에 세지 않음, 공고 삭제 처리 "미확인" | 실제 테이블로 바꾸고 42개로 셈, 공고 삭제 처리를 적음 |
| WBS | WD-03 대기 | WD-03 완료 (담당 유예린) |
| 테스트 | 없음 | `ApplicationScheduleTablesTest` 6건 |

## 테이블

| 테이블 | 칸 | 제약·인덱스 |
|---|---|---|
| `application` | id, user_id, posting_id, status(20, NOT NULL), memo(500, NULL), applied_at(DATETIME, NULL), created_at, updated_at | PK id, **UNIQUE (user_id, posting_id)**, FK user_id → users, FK posting_id → job_posting |
| `user_schedule` | id, user_id, posting_id(NULL), type(20, NOT NULL), title(100, NOT NULL), schedule_date(DATE, NOT NULL), schedule_time(TIME, NULL), memo(500, NULL), created_at, updated_at | PK id, FK user_id → users, FK posting_id → job_posting, INDEX `idx_user_schedule_user_date` (user_id, schedule_date), INDEX `idx_user_schedule_date` (schedule_date) |

- `updated_at`은 `scrap`과 같이 `ON UPDATE CURRENT_TIMESTAMP`로 둔다.
- `status`(PLANNED·APPLIED·INTERVIEW·OFFER·REJECTED)와 `type`(DEADLINE·INTERVIEW·ETC)은 DB CHECK 없이 서버가 검사한다. 12/03 W0-08b 결정(값 목록 CHECK는 WD-02에서 재검토)과 12/04 팀·알림 테이블의 방식 그대로다.
- `application`을 `PUT`으로 만들고 바꾸는 것(한 사람이 한 공고에 1건)은 UNIQUE가 받쳐 준다. 두 요청이 겹쳐도 DB가 한 건만 허락하므로, API는 중복 오류(`DataIntegrityViolationException`)를 같은 행의 수정으로 다시 처리하거나 409로 바꾸면 된다(WD-04에서 정한다).
- `user_schedule`은 같은 날짜에 여러 건을 허용한다(UNIQUE 없음). 일정에 공고를 연결하지 않아도 되므로 `posting_id`는 NULL을 받는다.
- 인덱스 두 개는 쓰임이 다르다. `(user_id, schedule_date)`는 "내 일정을 날짜 범위로"(S-34 월 단위 조회), `(schedule_date)`는 "그 날짜의 전체 일정"(이인지의 마감 D-1 알림 대상 조회)이다. 실제 MySQL에서 `EXPLAIN`으로 두 조회가 각각 해당 인덱스를 쓰는 것을 확인했다.

## 공고가 지워질 때 (ERD에서 미확인이던 것)

| 선택지 | 판단 |
|---|---|
| A. FK에 ON DELETE 없음 (RESTRICT) — **선택** | `scrap`·`ai_job.posting_id`·`posting_requirement`가 이미 이 방식이다. `AdminPostingService.delete`가 연결된 기록이 있으면 409 `POSTING_IN_USE`로 막고, 사전 확인에 없는 테이블은 DB의 FK 오류(`DataIntegrityViolationException`)를 잡아 같은 코드로 답한다. 새 코드 없이 새 테이블이 이미 보호된다 |
| B. `user_schedule.posting_id`만 ON DELETE SET NULL | 일정은 남지만 `application.posting_id`는 NOT NULL이라 지원 상태에는 쓸 수 없어 두 테이블 규칙이 갈린다. 저장소의 다른 FK 어디에도 ON DELETE 절이 없어 새 규칙이 하나 생긴다 |
| C. ON DELETE CASCADE | 운영자의 공고 삭제 한 번이 여러 사용자의 지원·일정 기록을 조용히 지운다. 개인 기록이 의도하지 않게 사라지는 쪽이라 피했다 |

- 공고를 지우는 경로는 코드상 `AdminPostingService.delete` 하나뿐이다(`DELETE FROM job_posting` 검색 결과). 시드 40건과 실시간 공고는 지우지 않는다.
- 감수한 단점: 사용자의 지원·일정이 걸린 공고는 운영자가 지울 수 없다. 이때 안내 문구는 일반형("다른 기록이 연결된 공고는 삭제할 수 없어요.")이다. 사전 확인(`scrap`·`posting_requirement`·`ai_job`)에 두 테이블을 더하면 문구가 구체적으로 나오지만, `AdminPostingService`는 이 변경의 범위 밖이라 고치지 않았다(문구를 구체화하는 후속은 선택).
- 다시 검토할 조건: 운영자가 공고를 자주 지워야 하는 요구가 생기면(지금은 수동 등록 공고만 지운다) 일정에 한해 B를 검토한다.

## 다른 파트에 미치는 영향

- **이인지 (WithdrawalService)**: 탈퇴는 `users` 행을 지우지 않고 `status`만 바꾸므로 새 FK 때문에 탈퇴가 막히지 않는다(테스트로 확인). 그러나 `application`·`user_schedule` 행은 탈퇴해도 남는다. 개인 기록 삭제 정책(명세서 16.4절)에 따라 `DELETE FROM application WHERE user_id=?`, `DELETE FROM user_schedule WHERE user_id=?`를 `WithdrawalService`에 더해야 한다. 이 변경은 그 파일을 고치지 않았다. 새 테이블의 행 삭제 확인 테스트는 이인지가 삭제를 넣을 때 함께 둔다(`ApplicationScheduleTablesTest`는 일부러 "탈퇴 뒤 행이 남아 있다"를 단정하지 않아, 삭제가 들어와도 깨지지 않는다).
- **이인지 (마감 D-1 알림)**: `user_schedule.schedule_date`를 읽는 날짜별 조회는 `idx_user_schedule_date`가 받친다. dedupe는 `notification.dedupe_key`가 이미 있다.
- **임주형**: 영향 없음. 분석·AI 코드는 두 테이블을 읽지 않는다.
- **운영 DB**: 한 번만 `2026-12-05-application-user-schedule.sql`을 실행한다. 빈 DB는 `schema.sql`로 이미 만들어져 실행하지 않는다.
- **로컬 DB 볼륨이 이미 있는 팀원**: `schema.sql`은 빈 볼륨에서만 실행되므로 위 마이그레이션 파일을 한 번 실행해야 한다.

## 검증 결과

| 확인 | 방법 | 결과 |
|---|---|---|
| 새 스키마와 마이그레이션 결과가 같은가 | MySQL 8.4.13(compose)에 임시 DB 2개: (a) 새 `schema.sql` (b) 마이그레이션 직전(origin/master) `schema.sql` + 마이그레이션 SQL. 두 테이블에 `SHOW CREATE TABLE` | 두 출력이 완전히 같다 (`diff` 차이 없음). 테이블 수 (a) 42, (b) 마이그레이션 전 40 |
| UNIQUE | 같은 (user_id, posting_id)로 `application` 두 번째 행 삽입 | 오류 1062 `Duplicate entry '1-1' for key 'application.user_id'` |
| 없는 부모 | `application.user_id=999999`, `application.posting_id=999999`, `user_schedule.posting_id=999999` | 세 번 모두 오류 1452 (`application_ibfk_1`, `application_ibfk_2`, `user_schedule_ibfk_2`) |
| 연결된 부모 삭제 | 지원 상태가 걸린 공고·사용자 삭제 | 오류 1451 (`application_ibfk_2`, `application_ibfk_1`) |
| NULL 허용 | `user_schedule`에 `posting_id` NULL 행, 시각·메모 없는 행, 공고·시각·메모 있는 행 | 2건 삽입 성공 |
| 멱등성 | 마이그레이션을 이미 적용한 DB에 다시 실행 | 오류 1050 `Table 'application' already exists`. 파일 머리말이 멱등하지 않다고 적었으므로 허용 |
| 인덱스 사용 | `EXPLAIN` 범위 조회(`user_id`+날짜 구간)와 날짜 조회 | 각각 `idx_user_schedule_user_date`, `idx_user_schedule_date` 사용 |
| 임시 DB 정리 | `DROP DATABASE` 후 `SHOW DATABASES` | 임시 DB 없음, 기본 `jobslab` DB는 건드리지 않음 |
| H2 테스트 | `ApplicationScheduleTablesTest` 6건 (중복 지원 1062 대응 예외, 없는 사용자·공고 FK, 일정 NULL·같은 날짜 여러 건, 일정 없는 공고 FK, 연결된 공고 삭제가 `POSTING_IN_USE` 409, 탈퇴가 막히지 않음) | 6건 통과 |
| mutation 검사 | `schema.sql`에서 (1) `application` UNIQUE 제거 (2) `user_schedule` 공고 FK 제거 (3) `application` 공고 FK 제거 후 같은 테스트 실행 | (1) 1건 실패(중복 지원), (2) 2건 실패(일정 FK·공고 삭제 보호), (3) 2건 실패(지원 FK·공고 삭제 보호). 원래 스키마로 되돌린 뒤 6건 통과 |
| 전체 백엔드 테스트 | `./gradlew cleanTest test` | 628건 실행, 실패 0·오류 0, 건너뜀 2건(이 변경과 무관한 기존 테스트). 모두 통과 |

- 미실행·미확인: API가 없어 화면·API 수준 확인은 해당 없음. 운영 DB(실서버)에는 아직 적용하지 않았다. 탈퇴 때 두 테이블 행이 지워지는지는 이인지 후속이다.
- 주의(테스트 환경): H2 테스트는 루트 `schema.sql`을 읽으므로 마이그레이션 SQL 자체는 H2로 검증되지 않는다. 마이그레이션은 위 MySQL 비교로 확인했다.
