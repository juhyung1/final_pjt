-- 직무실험실 schema (MySQL 8, utf8mb4). ERD 총괄: 유예린 · 작성: 이인지. ERD 초안 v1.3 확정 후 채운다.
SET NAMES utf8mb4;

-- ② 직무·역량 사전 (공공데이터) · 담당 임주형 (W1-05) · ERD v1.3 ② 구역
-- 시드: data/seed/dictionary_v1/seed_dictionary_v1.sql (job_role ~ baseline_job_ability)
-- 공공데이터 원천(ncs_unit, baseline_job_ability)은 적재만 하고 고치지 않는다.

CREATE TABLE job_role (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  name          VARCHAR(50)  NOT NULL,
  baseline_type VARCHAR(20)  NOT NULL,
  description   TEXT         NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uk_job_role_name UNIQUE (name),
  CONSTRAINT ck_job_role_baseline_type CHECK (baseline_type IN ('POSTING', 'NCS'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE ncs_unit (
  id             BIGINT       NOT NULL AUTO_INCREMENT,
  ncs_code       VARCHAR(30)  NOT NULL,
  sub_class_name VARCHAR(100) NOT NULL,
  unit_name      VARCHAR(100) NOT NULL,
  definition     TEXT         NULL,
  level          INT          NULL,
  version        VARCHAR(20)  NOT NULL,
  base_date      DATE         NOT NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uk_ncs_unit_code UNIQUE (ncs_code)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE competency (
  id                 BIGINT       NOT NULL AUTO_INCREMENT,
  ncs_unit_id        BIGINT       NOT NULL,
  display_name       VARCHAR(100) NOT NULL,
  dictionary_version VARCHAR(20)  NOT NULL,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_competency_ncs_unit FOREIGN KEY (ncs_unit_id) REFERENCES ncs_unit (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE role_competency (
  job_role_id   BIGINT   NOT NULL,
  competency_id BIGINT   NOT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (job_role_id, competency_id),
  CONSTRAINT fk_role_competency_job_role FOREIGN KEY (job_role_id) REFERENCES job_role (id),
  CONSTRAINT fk_role_competency_competency FOREIGN KEY (competency_id) REFERENCES competency (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE baseline_job_ability (
  id              BIGINT       NOT NULL AUTO_INCREMENT,
  job_role_id     BIGINT       NOT NULL,
  occupation_name VARCHAR(255) NOT NULL,
  unit_name       VARCHAR(200) NOT NULL,
  element_name    VARCHAR(500) NULL,
  baseline_type   VARCHAR(20)  NOT NULL,
  source          VARCHAR(200) NOT NULL,
  base_date       DATE         NOT NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_baseline_job_role FOREIGN KEY (job_role_id) REFERENCES job_role (id),
  CONSTRAINT ck_baseline_type CHECK (baseline_type IN ('POSTING', 'NCS'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE skill (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  competency_id BIGINT       NOT NULL,
  name          VARCHAR(100) NOT NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uk_skill_name UNIQUE (name),
  CONSTRAINT fk_skill_competency FOREIGN KEY (competency_id) REFERENCES competency (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE skill_alias (
  id         BIGINT       NOT NULL AUTO_INCREMENT,
  skill_id   BIGINT       NOT NULL,
  alias      VARCHAR(100) NOT NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uk_skill_alias UNIQUE (alias),
  CONSTRAINT fk_skill_alias_skill FOREIGN KEY (skill_id) REFERENCES skill (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE job_role_external (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  job_role_id   BIGINT       NOT NULL,
  provider      VARCHAR(20)  NOT NULL,
  external_code VARCHAR(50)  NOT NULL,
  job_name      VARCHAR(100) NOT NULL,
  summary       TEXT         NULL,
  synced_at     DATETIME     NOT NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uk_job_role_external UNIQUE (provider, external_code),
  CONSTRAINT fk_job_role_external_job_role FOREIGN KEY (job_role_id) REFERENCES job_role (id),
  CONSTRAINT ck_job_role_external_provider CHECK (provider IN ('CAREERNET'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- 나머지 도메인 (ERD v1.3)
CREATE TABLE users (id BIGINT AUTO_INCREMENT PRIMARY KEY, login_id VARCHAR(100) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL, name VARCHAR(100) NOT NULL, nickname VARCHAR(100) NOT NULL, role VARCHAR(20) NOT NULL DEFAULT 'USER', status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', terms_agreed_at DATETIME NULL, privacy_agreed_at DATETIME NULL, onboarding_seen_at DATETIME NULL, email_verified_at DATETIME NULL, password_version INT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, CHECK (role IN ('USER','MENTOR','ADMIN')), CHECK (status IN ('ACTIVE','WITHDRAWN'))) DEFAULT CHARSET=utf8mb4;
CREATE TABLE user_profile (user_id BIGINT PRIMARY KEY, learning_stage VARCHAR(50), weekly_minutes INT, explore_goal VARCHAR(20), project_name VARCHAR(255), project_end_date DATE, current_role VARCHAR(100), created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE user_interest_role (user_id BIGINT NOT NULL, job_role_id BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, job_role_id), FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (job_role_id) REFERENCES job_role(id)) DEFAULT CHARSET=utf8mb4;
-- 경험 기간(12/12). done_date 는 시작일(분석·체크인·챌린지가 쓴다). end_date NULL = 하루짜리 또는 진행 중(ongoing=TRUE). 종류 6개 추가(CHECK 이름 experience_type_chk).
CREATE TABLE experience (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, done_date DATE NOT NULL, end_date DATE NULL, ongoing BOOLEAN NOT NULL DEFAULT FALSE, type VARCHAR(20) NOT NULL, task TEXT NOT NULL, output_link VARCHAR(2048), title VARCHAR(100), revision INT NOT NULL DEFAULT 1, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id), CONSTRAINT experience_type_chk CHECK (type IN ('CLASS','ASSIGNMENT','PROJECT','SELF','INTERN','ACTIVITY','CONTEST','CERT','PARTTIME','OTHER'))) DEFAULT CHARSET=utf8mb4;
CREATE TABLE experience_competency (experience_id BIGINT NOT NULL, competency_id BIGINT NOT NULL, level INT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (experience_id, competency_id), FOREIGN KEY (experience_id) REFERENCES experience(id), FOREIGN KEY (competency_id) REFERENCES competency(id), CHECK (level IN (1,2))) DEFAULT CHARSET=utf8mb4;
CREATE TABLE checkin (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, experience_id BIGINT NOT NULL, job_role_id BIGINT, reason VARCHAR(20) NOT NULL, retry_intent INT, immersion INT, difficulty VARCHAR(255), done_date DATE NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (experience_id) REFERENCES experience(id), FOREIGN KEY (job_role_id) REFERENCES job_role(id), CHECK (retry_intent BETWEEN 1 AND 5), CHECK (immersion BETWEEN 1 AND 5)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE analysis_snapshot (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, period_start DATE NOT NULL, period_end DATE NOT NULL, explore_goal VARCHAR(20), input_revision INT NOT NULL, formula_version VARCHAR(30) NOT NULL, dictionary_version VARCHAR(30) NOT NULL, status VARCHAR(20) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id), CHECK (status IN ('CURRENT','STALE','INVALIDATED'))) DEFAULT CHARSET=utf8mb4;
CREATE TABLE analysis_score (id BIGINT AUTO_INCREMENT PRIMARY KEY, snapshot_id BIGINT NOT NULL, job_role_id BIGINT NOT NULL, experience_score DECIMAL(10,4), preference_score DECIMAL(10,4), evidence_count INT NOT NULL DEFAULT 0, preference_days INT NOT NULL DEFAULT 0, quadrant VARCHAR(50), hold_reason VARCHAR(255), created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (snapshot_id) REFERENCES analysis_snapshot(id), FOREIGN KEY (job_role_id) REFERENCES job_role(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE analysis_evidence (id BIGINT AUTO_INCREMENT PRIMARY KEY, snapshot_id BIGINT NOT NULL, source_type VARCHAR(20) NOT NULL, source_id BIGINT NOT NULL, source_revision INT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (snapshot_id) REFERENCES analysis_snapshot(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE ai_job (id BIGINT AUTO_INCREMENT PRIMARY KEY, owner_id BIGINT NOT NULL, snapshot_id BIGINT, job_role_id BIGINT, posting_id BIGINT, experience_id BIGINT, experiment_id BIGINT, feature VARCHAR(20) NOT NULL, status VARCHAR(20) NOT NULL, input_hash VARCHAR(255), prompt_version VARCHAR(50), model VARCHAR(100), idempotency_key VARCHAR(255) NOT NULL UNIQUE, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (owner_id) REFERENCES users(id), FOREIGN KEY (snapshot_id) REFERENCES analysis_snapshot(id), FOREIGN KEY (job_role_id) REFERENCES job_role(id), CHECK (status IN ('PENDING','RUNNING','SUCCEEDED','FAILED'))) DEFAULT CHARSET=utf8mb4;
CREATE TABLE ai_result (id BIGINT AUTO_INCREMENT PRIMARY KEY, ai_job_id BIGINT NOT NULL UNIQUE, body JSON NOT NULL, validated BOOLEAN NOT NULL DEFAULT FALSE, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (ai_job_id) REFERENCES ai_job(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE ai_call_log (id BIGINT AUTO_INCREMENT PRIMARY KEY, ai_job_id BIGINT NOT NULL, token_usage INT, latency_ms INT, validation_error VARCHAR(255), created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (ai_job_id) REFERENCES ai_job(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE experiment_proposal (id BIGINT AUTO_INCREMENT PRIMARY KEY, ai_job_id BIGINT NOT NULL, user_id BIGINT NOT NULL, job_role_id BIGINT NOT NULL, task TEXT NOT NULL, budget_minutes INT NOT NULL, expected_output VARCHAR(255), criterion VARCHAR(255), retro_question TEXT, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (ai_job_id) REFERENCES ai_job(id), FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (job_role_id) REFERENCES job_role(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE experiment (id BIGINT AUTO_INCREMENT PRIMARY KEY, owner_id BIGINT NOT NULL, proposal_id BIGINT UNIQUE, job_role_id BIGINT NOT NULL, task TEXT NOT NULL, budget_minutes INT NOT NULL, expected_output VARCHAR(255), criterion VARCHAR(255), status VARCHAR(20) NOT NULL, before_snapshot_id BIGINT, after_snapshot_id BIGINT, stop_reason VARCHAR(255), created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (owner_id) REFERENCES users(id), FOREIGN KEY (proposal_id) REFERENCES experiment_proposal(id), FOREIGN KEY (job_role_id) REFERENCES job_role(id), FOREIGN KEY (before_snapshot_id) REFERENCES analysis_snapshot(id), FOREIGN KEY (after_snapshot_id) REFERENCES analysis_snapshot(id), CHECK (status IN ('PLANNED','IN_PROGRESS','COMPLETED','STOPPED'))) DEFAULT CHARSET=utf8mb4;
-- 회고 결과물 링크 여러 개 (12/10). output_links 는 링크 최대 5개의 JSON 배열 글자(TEXT, 링크 없으면 NULL), output_link 는 그 첫 링크(AI 회고 코칭이 읽는다). output_links 가 NULL 인 옛 행은 서버가 output_link 한 개로 읽는다.
CREATE TABLE retrospective (id BIGINT AUTO_INCREMENT PRIMARY KEY, experiment_id BIGINT NOT NULL UNIQUE, actual TEXT NOT NULL, output_link VARCHAR(2048), output_links TEXT NULL, difficulty VARCHAR(255), retry_intent INT, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (experiment_id) REFERENCES experiment(id), CHECK (retry_intent BETWEEN 1 AND 5)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE job_posting (id BIGINT AUTO_INCREMENT PRIMARY KEY, provider VARCHAR(30) NOT NULL, external_id VARCHAR(255), title VARCHAR(255) NOT NULL, company VARCHAR(255) NOT NULL, job_role_id BIGINT NOT NULL, career_condition VARCHAR(20) NOT NULL, source_url VARCHAR(2048), ncs_codes VARCHAR(1000), published_at DATE, expires_at DATE, collected_at DATETIME, content_hash VARCHAR(255), eval_split VARCHAR(20) NOT NULL DEFAULT 'NONE', registered_by BIGINT, body LONGTEXT, ai_summary TEXT NULL, ai_summary_at DATETIME NULL, ai_summary_failed_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (provider, external_id), FOREIGN KEY (job_role_id) REFERENCES job_role(id), FOREIGN KEY (registered_by) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE posting_requirement (id BIGINT AUTO_INCREMENT PRIMARY KEY, posting_id BIGINT NOT NULL, competency_id BIGINT, skill_id BIGINT, requirement_type VARCHAR(20) NOT NULL, quote TEXT, quote_start INT, quote_end INT, extracted_by VARCHAR(20), review_status VARCHAR(20), created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (posting_id) REFERENCES job_posting(id), FOREIGN KEY (competency_id) REFERENCES competency(id), FOREIGN KEY (skill_id) REFERENCES skill(id)) DEFAULT CHARSET=utf8mb4;
-- ai_job.posting_id: 공고 추출(EXTRACT) 작업의 대상 공고. job_posting 이 ai_job 보다 뒤에 만들어져 FK 를 여기서 건다 (W2-09).
ALTER TABLE ai_job ADD FOREIGN KEY (posting_id) REFERENCES job_posting(id);
CREATE TABLE scrap (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, posting_id BIGINT NOT NULL, title_snapshot VARCHAR(255) NOT NULL, company_snapshot VARCHAR(255) NOT NULL, expires_at_snapshot DATE, reason VARCHAR(255), note TEXT, saved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (user_id, posting_id), FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (posting_id) REFERENCES job_posting(id)) DEFAULT CHARSET=utf8mb4;
-- 실시간 공공기관 공고의 관심 공고 (12/22). 공공데이터 목록에서 빠져도 볼 수 있게 제목·기관·마감일과 상세(snapshot, JSON)를 복사해 둔다. live_posting_id 는 공공데이터 일련번호라 FK 가 없다
CREATE TABLE live_scrap (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, live_posting_id BIGINT NOT NULL, title VARCHAR(255) NOT NULL, company VARCHAR(255) NOT NULL, expires_at DATE NULL, snapshot MEDIUMTEXT NOT NULL, reason VARCHAR(255), note TEXT, saved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (user_id, live_posting_id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE follow (follower_id BIGINT NOT NULL, followee_id BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (follower_id, followee_id), FOREIGN KEY (follower_id) REFERENCES users(id), FOREIGN KEY (followee_id) REFERENCES users(id), CHECK (follower_id <> followee_id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE post (id BIGINT AUTO_INCREMENT PRIMARY KEY, author_id BIGINT NOT NULL, board_type VARCHAR(20) NOT NULL, job_role_id BIGINT, experiment_id BIGINT, title VARCHAR(255) NOT NULL, body TEXT NOT NULL, anonymous BOOLEAN NOT NULL DEFAULT FALSE, visibility VARCHAR(30) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, view_count INT NOT NULL DEFAULT 0, pinned_at DATETIME NULL, FOREIGN KEY (author_id) REFERENCES users(id), FOREIGN KEY (job_role_id) REFERENCES job_role(id), FOREIGN KEY (experiment_id) REFERENCES experiment(id)) DEFAULT CHARSET=utf8mb4;
-- 답글(12/21): parent_id 는 원댓글 id(답글의 답글도 같은 원댓글에 단다, 1단계). 답글이 달린 원댓글을 지우면 deleted_at 만 채워 "삭제된 댓글"로 남긴다
-- reply_to_user_id(12/22): 답글에 단 답글이면 그 상대 회원("@닉네임" 표시). 상대 댓글이 지워져도 남도록 회원을 가리킨다. FK 를 두지 않는다: 댓글 INSERT 가 상대 users 행까지 잠가 교착될 수 있다
CREATE TABLE comment (id BIGINT AUTO_INCREMENT PRIMARY KEY, post_id BIGINT NOT NULL, author_id BIGINT NOT NULL, parent_id BIGINT NULL, reply_to_user_id BIGINT NULL, body TEXT NOT NULL, deleted_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (post_id) REFERENCES post(id), FOREIGN KEY (author_id) REFERENCES users(id), CONSTRAINT fk_comment_parent FOREIGN KEY (parent_id) REFERENCES comment(id)) DEFAULT CHARSET=utf8mb4;
-- 커뮤니티 글 참여 (WT-07). 좋아요·스크랩은 (글, 회원) 한 쌍이 한 행. 신고는 사유 코드(값 목록 CHECK 없음, 서버 검사)+선택 메모, 1인 1회. 기록만 하고 글을 숨기지 않는다
CREATE TABLE post_like (post_id BIGINT NOT NULL, user_id BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (post_id, user_id), FOREIGN KEY (post_id) REFERENCES post(id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE post_scrap (post_id BIGINT NOT NULL, user_id BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (post_id, user_id), FOREIGN KEY (post_id) REFERENCES post(id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE post_report (id BIGINT AUTO_INCREMENT PRIMARY KEY, post_id BIGINT NOT NULL, reporter_id BIGINT NOT NULL, reason VARCHAR(30) NOT NULL, memo VARCHAR(500) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, target_author_id BIGINT NULL, UNIQUE (post_id, reporter_id), FOREIGN KEY (reporter_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
-- 댓글·답글 신고(12/21): 글 신고와 같은 사유·메모, 1인 1회. 기록만 하고 숨기지 않는다. 글·댓글을 지워도 신고 기록은 남기려고 post_id·comment_id 에 FK 를 두지 않는다. target_author_id 도 FK 가 없다: 있으면 신고 INSERT 가 글을 잠근 채 글쓴이 users 행을 잠가 댓글 작성(users → post)과 교착될 수 있다
CREATE TABLE comment_report (id BIGINT AUTO_INCREMENT PRIMARY KEY, comment_id BIGINT NOT NULL, reporter_id BIGINT NOT NULL, reason VARCHAR(30) NOT NULL, memo VARCHAR(500) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, target_author_id BIGINT NULL, UNIQUE (comment_id, reporter_id), FOREIGN KEY (reporter_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE challenge (id BIGINT AUTO_INCREMENT PRIMARY KEY, job_role_id BIGINT NOT NULL, title VARCHAR(255) NOT NULL, description TEXT, image_path VARCHAR(2048), start_date DATE NOT NULL, end_date DATE NOT NULL, target_count INT NOT NULL, deleted BOOLEAN NOT NULL DEFAULT FALSE, created_by BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (job_role_id) REFERENCES job_role(id), FOREIGN KEY (created_by) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE participation (id BIGINT AUTO_INCREMENT PRIMARY KEY, challenge_id BIGINT NOT NULL, user_id BIGINT NOT NULL, status VARCHAR(30) NOT NULL, joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (challenge_id, user_id), FOREIGN KEY (challenge_id) REFERENCES challenge(id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE certification (id BIGINT AUTO_INCREMENT PRIMARY KEY, participation_id BIGINT NOT NULL, activity_type VARCHAR(20) NOT NULL, activity_id BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (participation_id, activity_type, activity_id), FOREIGN KEY (participation_id) REFERENCES participation(id)) DEFAULT CHARSET=utf8mb4;
-- JL11 팀 초대·피드백 (WD-01, 12/04). 값 목록 CHECK 없음, 길이·형식은 서버 검사
CREATE TABLE team (id BIGINT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(30) NOT NULL, invite_code VARCHAR(8) NOT NULL UNIQUE, created_by BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (created_by) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE team_member (team_id BIGINT NOT NULL, user_id BIGINT NOT NULL UNIQUE, joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (team_id, user_id), FOREIGN KEY (team_id) REFERENCES team(id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE team_share (team_id BIGINT NOT NULL, experience_id BIGINT NOT NULL, shared_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (team_id, experience_id), FOREIGN KEY (team_id) REFERENCES team(id), FOREIGN KEY (experience_id) REFERENCES experience(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE peer_feedback (id BIGINT AUTO_INCREMENT PRIMARY KEY, experience_id BIGINT NOT NULL, team_id BIGINT NOT NULL, author_id BIGINT NOT NULL, body VARCHAR(500) NOT NULL, adopted BOOLEAN NOT NULL DEFAULT FALSE, experience_revision INT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, adopted_at DATETIME, updated_at DATETIME NULL, FOREIGN KEY (experience_id) REFERENCES experience(id), FOREIGN KEY (team_id) REFERENCES team(id), FOREIGN KEY (author_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_peer_feedback_experience ON peer_feedback (experience_id);
-- JL15 멘토 공유·JL16 GitHub 연결 (WD-01, 12/05). 값 목록 CHECK 없음, 길이·형식은 서버 검사. 토큰 원문·OAuth 토큰은 저장하지 않는다
CREATE TABLE share_link (id BIGINT AUTO_INCREMENT PRIMARY KEY, owner_id BIGINT NOT NULL, snapshot_id BIGINT NOT NULL, job_role_id BIGINT NOT NULL, include_experiences BOOLEAN NOT NULL DEFAULT FALSE, show_nickname BOOLEAN NOT NULL DEFAULT FALSE, token_hash CHAR(64) NOT NULL UNIQUE, token_enc VARCHAR(255) NULL, expires_at DATETIME NOT NULL, revoked_at DATETIME NULL, view_count INT NOT NULL DEFAULT 0, last_viewed_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (owner_id) REFERENCES users(id), FOREIGN KEY (snapshot_id) REFERENCES analysis_snapshot(id), FOREIGN KEY (job_role_id) REFERENCES job_role(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_share_link_owner_created ON share_link (owner_id, created_at);
-- 12/21 구글 로그인: 한 회원에 GitHub 연결과 구글 로그인이 같이 있을 수 있어 UNIQUE(user_id) 를 UNIQUE(user_id, provider) 로 바꿨다
CREATE TABLE oauth_account (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, provider VARCHAR(20) NOT NULL, provider_user_id VARCHAR(64) NOT NULL, provider_login VARCHAR(100) NOT NULL, connected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT uq_oauth_user_provider UNIQUE (user_id, provider), UNIQUE (provider, provider_user_id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE evidence_link (id BIGINT AUTO_INCREMENT PRIMARY KEY, experience_id BIGINT NOT NULL, user_id BIGINT NOT NULL, kind VARCHAR(10) NOT NULL, url VARCHAR(300) NOT NULL, owner VARCHAR(39) NOT NULL, repo VARCHAR(100) NOT NULL, pr_number INT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (experience_id, url), FOREIGN KEY (experience_id) REFERENCES experience(id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
-- 알림 (WD-01, 12/04). type·target_type 값 목록 CHECK 없음, 서버 검사. dedupe_key 는 스케줄러 중복 방지용(이벤트 알림은 NULL)
CREATE TABLE notification (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, type VARCHAR(30) NOT NULL, target_type VARCHAR(20) NOT NULL, target_id BIGINT NOT NULL, actor_id BIGINT NULL, message VARCHAR(255) NOT NULL, read_at DATETIME NULL, dedupe_key VARCHAR(100) NULL UNIQUE, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (actor_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_notification_user_created ON notification (user_id, created_at);
CREATE INDEX idx_notification_user_read ON notification (user_id, read_at);
-- 90일 지난 알림을 created_at 만으로 찾아 지우는 스케줄러용 (WD-01, 12/07)
CREATE INDEX idx_notification_created ON notification (created_at);
CREATE TABLE mentor_application (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, field VARCHAR(30) NOT NULL, career VARCHAR(100) NOT NULL, intro VARCHAR(500) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'PENDING', reviewed_by BIGINT NULL, reviewed_at DATETIME NULL, reject_reason VARCHAR(200) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (reviewed_by) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_mentor_application_user ON mentor_application (user_id, id);
CREATE INDEX idx_mentor_application_status ON mentor_application (status, id);
-- JL19 지원 상태·JL20 내 일정 (WD-03, 12/05). status·type 값 목록 CHECK 없음, 서버 검사. 공고 FK 는 scrap 처럼 ON DELETE 없음(공고를 지우면 막힌다)
CREATE TABLE application (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, posting_id BIGINT NOT NULL, status VARCHAR(20) NOT NULL, memo VARCHAR(500) NULL, applied_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (user_id, posting_id), FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (posting_id) REFERENCES job_posting(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE live_application (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, live_posting_id BIGINT NOT NULL, title VARCHAR(255) NOT NULL, company VARCHAR(255) NOT NULL, expires_at DATE NULL, snapshot MEDIUMTEXT NOT NULL, status VARCHAR(20) NOT NULL, memo VARCHAR(500) NULL, applied_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (user_id, live_posting_id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE user_schedule (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, posting_id BIGINT NULL, live_posting_id BIGINT NULL, type VARCHAR(20) NOT NULL, title VARCHAR(100) NOT NULL, schedule_date DATE NOT NULL, schedule_time TIME NULL, memo VARCHAR(500) NULL, source VARCHAR(20) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (posting_id) REFERENCES job_posting(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_user_schedule_user_date ON user_schedule (user_id, schedule_date);
CREATE INDEX idx_user_schedule_date ON user_schedule (schedule_date);
-- B1 경험→역량 추천 (WD-01, 12/07). ai_job.experience_id 는 SKILL_TAG 작업의 대상 경험(FK 없음, 경험 삭제 때 서버가 추천·결과·호출 기록은 지우고 작업 행은 experience_id 만 NULL 로 남긴다. 하루 한도를 계속 세기 위해서다).
-- decision·suggested_level 값 목록 CHECK 없음, 서버 검사. suggestion_rank 는 예약어 rank 를 피한 이름
CREATE INDEX idx_ai_job_experience ON ai_job (experience_id);
CREATE TABLE skill_tag_suggestion (id BIGINT AUTO_INCREMENT PRIMARY KEY, experience_id BIGINT NOT NULL, ai_job_id BIGINT NOT NULL, competency_id BIGINT NOT NULL, experience_revision INT NOT NULL, suggestion_rank INT NOT NULL, suggested_level INT NOT NULL, reason VARCHAR(200) NULL, decision VARCHAR(10) NOT NULL DEFAULT 'PENDING', decided_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (ai_job_id, competency_id), FOREIGN KEY (experience_id) REFERENCES experience(id), FOREIGN KEY (ai_job_id) REFERENCES ai_job(id), FOREIGN KEY (competency_id) REFERENCES competency(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_skill_tag_suggestion_experience ON skill_tag_suggestion (experience_id);
-- 알림에서 AI 화면으로 이동 (WD-01, 12/07). ai_job.experiment_id 는 RETRO 작업의 대상 실험 id (FK 없음, experience_id 와 같다. 이전 RETRO 행은 NULL).
-- 실험이 지워져도 값은 남는다(알림 클릭 뒤 화면이 404 를 받으면 목록으로 돌아간다). 칸은 위 CREATE TABLE ai_job 에 있다.
-- 운영자 설정 (12/14). 키-값 한 줄씩. 행이 없으면 서버가 기본값(챗봇 스위치는 OFF)으로 본다. updated_by 는 바꾼 운영자 users.id(FK 없음, 탈퇴·삭제와 무관하게 이력만 남긴다)
CREATE TABLE app_setting (setting_key VARCHAR(50) PRIMARY KEY, setting_value VARCHAR(255) NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, updated_by BIGINT NULL) DEFAULT CHARSET=utf8mb4;
-- 이메일 가입·비밀번호 찾기 (WT-07, 12/22). users.email_verified_at 이 있는 계정만 비밀번호 찾기를 쓰고, password_version 이 바뀌면 다른 로그인 세션이 끊긴다.
-- 인증 번호·재설정 링크는 해시만 저장한다. email_hash 는 소문자 주소의 SHA-256, client_hash 는 접속 주소의 해시다. 하루 지난 요청 기록과 시간이 지난 번호·링크는 서버가 지운다.
CREATE TABLE mail_request (id BIGINT AUTO_INCREMENT PRIMARY KEY, purpose VARCHAR(20) NOT NULL, email_hash CHAR(64) NOT NULL, client_hash CHAR(64) NOT NULL, created_at DATETIME NOT NULL) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_mail_request_email ON mail_request (email_hash, created_at);
CREATE INDEX idx_mail_request_client ON mail_request (client_hash, created_at);
CREATE TABLE signup_code (id BIGINT AUTO_INCREMENT PRIMARY KEY, email_hash CHAR(64) NOT NULL UNIQUE, code_hash VARCHAR(255) NOT NULL, attempts INT NOT NULL DEFAULT 0, expires_at DATETIME NOT NULL, created_at DATETIME NOT NULL) DEFAULT CHARSET=utf8mb4;
CREATE TABLE password_reset_token (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE, expires_at DATETIME NOT NULL, used_at DATETIME NULL, created_at DATETIME NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
-- 내가 쓴 자소서 (12/23, WT-07). 공고마다 한 건. questions 는 문항 1~3개의 JSON 배열 글자([{question,limit,text}]), excluded_experience_ids 는 초안에서 뺀 경험 id 를 쉼표로 이은 글자.
-- version 은 처음 저장한 시각(밀리초)에서 시작해 저장할 때마다 1씩 오른다(지우고 다시 만들어도 번호가 겹치지 않는다). 화면이 읽었던 version 과 다르면 저장을 막아 다른 기기에서 쓴 글을 덮지 않는다.
CREATE TABLE cover_letter (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, posting_id BIGINT NOT NULL, questions MEDIUMTEXT NOT NULL, excluded_experience_ids VARCHAR(1000) NULL, finished BOOLEAN NOT NULL DEFAULT FALSE, version BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (user_id, posting_id), FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (posting_id) REFERENCES job_posting(id)) DEFAULT CHARSET=utf8mb4;
