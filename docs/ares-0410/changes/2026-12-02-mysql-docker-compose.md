# 로컬 MySQL 8.4를 docker compose로 고정

- 기록 주체: ares-0410
- 상태: 채택 (2026-12-02)

## 변경 전후

- 전: MySQL 8.4는 문서(요약 §8, README)에만 적혀 있었다. 각자 MySQL을 설치하고 DB 생성, `schema.sql`, 시드를 손으로 넣었다. 팀원마다 버전이 다를 수 있었다.
- 후: 저장소 루트 [docker-compose.yml](../../../docker-compose.yml)이 `mysql:8.4` 이미지를 띄운다. 처음 뜰 때 `jobslab` DB와 `.env`의 `DB_USERNAME` 사용자를 만든다. 이어서 스키마, 역량 사전 시드, 공고 40건 시드를 차례로 넣는다.

## 주요 흐름

1. `.env`에 `DB_USERNAME`(root 제외), `DB_PASSWORD`, `DB_ROOT_PASSWORD`를 넣는다. `DB_PORT`는 선택이고 기본값은 3306이다.
2. 저장소 루트에서 `docker compose up -d`를 실행한다.
3. 데이터 볼륨이 비어 있으면 `/docker-entrypoint-initdb.d`의 `01_schema.sql` → `02_seed_dictionary_v1.sql` → `03_seed_postings_v1.sql` 순서로 한 번 실행된다.
4. 백엔드는 기존처럼 `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`로 접속한다. 백엔드 설정은 바꾸지 않았다.

## 비교한 선택지

| 선택지 | 장점 | 단점 |
|---|---|---|
| 각자 MySQL 8.4 설치 (기존) | 추가 도구가 필요 없다 | 버전이 어긋날 수 있다. 스키마와 시드를 손으로 넣어야 한다 |
| docker compose (채택) | 버전이 파일 한 곳에 고정된다. 첫 실행 때 스키마와 시드가 자동으로 들어간다 | Docker Desktop이 필요하다. 이미 3306을 쓰는 로컬 MySQL과 포트가 겹칠 수 있다 |
| Testcontainers | 테스트마다 새 DB를 띄운다 | 테스트용이라 개발 중 `bootRun`에 쓰는 DB를 대신하지 못한다 |

- 이미지 태그는 `8.4`다. 8.4 LTS 안의 패치 버전은 이미지를 새로 받을 때 올라간다. 패치까지 고정하는 것은 필요해지면 다시 정한다.
- 포트가 겹치면 `DB_PORT`를 바꾸고 `DB_URL`의 포트도 맞춘다.

## 영향 범위

- [.env.example](../../../.env.example): `DB_ROOT_PASSWORD`, `DB_PORT`(선택)를 추가했다.
- [루트 README](../../../README.md) 5.3, [backend README](../../../backend/README.md) 3절: compose로 띄우는 방법을 적었다.
- 시드 파일을 바꾸면 이미 만든 볼륨에는 반영되지 않는다. `docker compose down -v`로 지우고 다시 띄워야 한다.

## 검증

- `docker compose --env-file <임시 파일> config -q`: 통과. 테스트용 값은 임시 파일에만 넣고 지웠다.
- `DB_USERNAME`을 빼고 실행: `required variable DB_USERNAME is missing a value` 오류로 멈추는 것을 확인했다.
- `docker compose up -d` (Docker 29.9.3, `DB_PORT=3307`): healthy. 로그에서 `01_schema.sql` → `02_seed_dictionary_v1.sql` → `03_seed_postings_v1.sql` 순서 실행을 확인했다.
- 앱 사용자로 조회: `VERSION()` 8.4.13, `utf8mb4` / `utf8mb4_0900_ai_ci`, `jobslab` 테이블 32개, `job_role` 4건, `competency` 25건, `job_posting` 40건. 한글 이름은 `HEX`로 UTF-8 저장을 확인했다.
- 백엔드 `bootRun`을 이 DB에 붙여 `GET /api/health` → `UP`, `GET /api/job-roles` → 4건, `GET /api/job-roles/1` → 역량 7개를 확인했다.

## 작업 중 확인한 것

- 작업한 PC는 설치형 MySQL이 3306을 쓰고 있었다. 그래서 `DB_PORT=3307`로 띄웠다. 포트를 바꾸면 `DB_URL`의 포트도 같이 바꿔야 한다.
- Docker를 켠 뒤 `bootRun`이 8080·8081에서 "Port was already in use"로 멈췄다. 그 포트를 쓰는 프로세스는 없었다. `netsh interface ipv4 show excludedportrange protocol=tcp`에서 Windows가 8004–8103을 예약해 둔 것을 확인했다. 검증은 `--server.port=8200`으로 했다. 예약 범위를 푸는 방법(관리자 권한 필요)은 시도하지 않아 미확인이다.
