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
