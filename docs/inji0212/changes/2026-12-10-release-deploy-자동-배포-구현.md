# release/deploy 자동 배포 구현

- 기록 주체: inji0212
- 브랜치: `feature/oci-ghcr-auto-deploy` (PR #473으로 병합됨, 이후 `release/deploy` 생성)
- 상태: 구현·병합 완료. Actions 첫 실행과 GHCR 푸시, VM 설치·교체는 확인(결과는 설계 결정 문서 하단). 실서버 롤백은 미검증
- 설계 이유와 대안 비교: [자동 배포 설계 결정](../decisions/2026-12-10-release-deploy-자동-배포-설계.md) · 시행착오: [Oracle 배포 시행착오](../troubleshooting/2026-12-10-oracle-배포-시행착오.md)

## 변경 전후

- 변경 전: 배포는 사람이 로컬에서 이미지를 빌드해 `docker save`로 VM에 옮기고 `compose up`을 직접 실행했다([EC2 공개 배포](2026-12-09-EC2-공개-배포.md)).
- 변경 후: `release/deploy` 브랜치가 갱신되면 Actions가 검증·이미지 빌드·GHCR 푸시를 하고, VM의 타이머가 새 이미지를 감지해 백업 후 교체하고 실패하면 되돌린다.
- 이 PR은 배포 파일(`compose.production.yml`, Dockerfile, Caddyfile, `deploy/`)을 처음으로 저장소에 올리는 PR이기도 하다. 이 파일들은 이전 작업 폴더에만 있었고 git에 올라가 있지 않았다. 동작 설명은 [EC2 공개 배포](2026-12-09-EC2-공개-배포.md)에 있다.

## 변경 파일과 역할

| 파일 | 역할 |
|---|---|
| `.github/workflows/pr-validation.yml` | 기존 검증. 트리거에 `release/deploy` 대상 PR과 `workflow_call`을 더했다(3줄). 기존 job·step은 그대로 |
| `.github/workflows/deploy.yml` (신규) | `release/deploy` push 시 검증 → 이미지 빌드·GHCR 푸시 |
| `compose.production.yml` | backend·web에 `image:` 추가(기존 `build:` 유지) |
| `deploy/.env.example` | `GHCR_OWNER`, `APP_TAG` 설명 추가(비밀 값 아님) |
| `deploy/oci/update.sh` (신규) | VM 업데이터: pull·비교·백업·교체·헬스체크·롤백 |
| `deploy/oci/fitroute-update.service`, `.timer` (신규) | `update.sh`를 3분마다 실행 |
| `deploy/oci/README.md` (신규) | 서버 설치, 수동 롤백, 스키마 변경 배포 절차, 한계 |
| `backend/Dockerfile`, `frontend/Dockerfile`, `.dockerignore`, `frontend/Caddyfile`, `deploy/compose.offline.yml`, `deploy/ec2.yml` | 이전 배포 작업 파일을 그대로 저장소에 포함(Caddyfile은 보안 헤더·`default_sni`가 들어간 최신본). 이 PR에서 내용을 새로 바꾼 것은 없다 |

## 흐름: push → Actions → GHCR → VM → 헬스체크 → 롤백

```
release/deploy push
 → deploy.yml  verify (pr-validation.yml 재사용)
 → deploy.yml  publish ×2 (backend, web 병렬): 빌드 → ghcr.io/<owner>/final_pjt-{backend,web}:{sha-xxxxxxx, release}
 → (VM) fitroute-update.timer 가 3분마다 fitroute-update.service 실행 → update.sh
 → docker pull :release → 실행 중 이미지 ID와 비교
     같음 → 아무것도 하지 않음
     다름 → mysqldump 백업 → 현재 이미지를 :previous 태그 → docker compose up -d --no-build --pull never
          → 120초 안에 컨테이너 healthy + 내부 /api/health 성공 → 성공, 이전 dangling 이미지 정리
          → 실패 → :previous 를 :release 로 되돌려 재기동, 실패 이미지 ID 기록(같은 이미지 재시도 안 함)
```

### 1. `pr-validation.yml`: 재사용 가능한 워크플로

```yaml
on:
  pull_request:
    branches: [master, release/deploy]
  workflow_dispatch:
  workflow_call:   # 다른 워크플로가 이 파일을 job처럼 부를 수 있게 한다
```

`workflow_call`은 "이 워크플로 파일을 함수처럼 호출할 수 있다"는 선언이다. `deploy.yml`이 같은 검증 코드를 복사하지 않고 그대로 재사용한다.

### 2. `deploy.yml`

```yaml
concurrency:
  group: deploy-release
  cancel-in-progress: false

jobs:
  verify:
    uses: ./.github/workflows/pr-validation.yml
  publish:
    needs: verify
    if: github.ref == 'refs/heads/release/deploy'
    permissions: { contents: read, packages: write }
    strategy:
      matrix:
        include:
          - { image: backend, context: ./backend }
          - { image: web,     context: ./frontend }
```

- `concurrency`(동시성 그룹): 같은 그룹 이름의 실행은 한 번에 하나만 돈다. `cancel-in-progress: false`라 진행 중인 배포를 끊지 않고 뒤 실행이 기다린다. 배포를 반쯤 끊으면 이미지 태그가 어긋나기 때문이다.
- `needs: verify`: verify job이 성공해야 publish가 시작된다. 테스트가 실패한 코드는 이미지가 되지 않는다.
- `uses: ./.github/workflows/...`: 같은 저장소의 다른 워크플로를 호출한다(위 `workflow_call`과 짝).
- `permissions: packages: write`: 기본 `GITHUB_TOKEN`이 GHCR에 푸시할 수 있게 job에만 권한을 준다. 별도 비밀 값은 쓰지 않는다.
- `strategy.matrix`: 같은 단계를 backend·web 두 번 돌리되 `context`(Dockerfile이 있는 폴더)만 바꾼다.
- `if: github.ref == 'refs/heads/release/deploy'`: 수동 실행을 다른 브랜치에서 해도 `release` 태그를 덮지 않는다.

태그와 라벨은 `docker/metadata-action`이 계산한다.

```yaml
tags: |
  type=sha,prefix=sha-,format=short   # sha-1a2b3c4  (되돌릴 때 쓰는 고정 태그)
  # release 이동 태그는 여기서 올리지 않는다. 두 이미지가 모두 성공한 뒤 release job이 옮긴다(Codex P2 반영).
labels: |
  org.opencontainers.image.source=<저장소 URL>   # GHCR가 이미지를 이 저장소에 연결
```

`:release`는 "가장 최근 배포 후보"를 가리키며, backend·web 빌드가 둘 다 성공한 뒤 `release` job이 `docker buildx imagetools create`로 같은 `sha-…` 이미지에 태그만 붙여 옮긴다(재빌드 없음). VM은 두 이미지의 `org.opencontainers.image.revision` 라벨이 같을 때만 교체한다. `sha-…`는 한 커밋에 고정되어 영영 움직이지 않는다. 빌드 캐시는 `cache-from/to: type=gha`로 GitHub의 캐시 저장소를 쓴다. 소유자 이름은 GHCR이 소문자만 허용해서 `${GITHUB_REPOSITORY_OWNER,,}`(bash의 소문자 변환)로 바꾼다. 푸시한 태그와 digest는 job 요약(`GITHUB_STEP_SUMMARY`)에 출력한다. `linux/amd64`만 빌드하는 이유는 VM이 x86_64이기 때문이다(Ampere A1이 확보되면 `linux/arm64`를 추가해야 한다).

### 3. `compose.production.yml`

```yaml
backend:
  image: ghcr.io/${GHCR_OWNER:-juhyung1}/final_pjt-backend:${APP_TAG:-release}
  build: ./backend
```

`image`와 `build`를 같이 쓰면 Compose는 `up --build`일 때는 직접 빌드해 그 이름으로 태그하고, `--no-build --pull never`일 때는 이미 로컬에 있는 그 이름의 이미지를 쓴다. `${VAR:-기본값}`은 환경변수가 없을 때 기본값을 쓰는 문법이다. `deploy/compose.offline.yml`은 backend의 `image`만 덮어쓰므로 충돌하지 않는다(`docker compose config`로 확인).

### 4. VM 업데이터 `update.sh` 핵심

- 동시 실행 방지: `exec 9>"$LOCK_FILE"; flock -n 9 || exit 0` (파일 잠금. 이미 돌고 있으면 조용히 종료)
- 변경 판단: `docker pull` 후 `docker image inspect`의 ID와 실행 중 컨테이너의 `.Image`를 비교한다. 같으면 로그도 남기지 않고 끝난다.
- 백업(비밀이 호스트에 안 남음):
  ```bash
  compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction ... jobslab' | gzip > "$backup.tmp"
  ```
  작은따옴표 안의 `$MYSQL_ROOT_PASSWORD`는 호스트 셸이 아니라 컨테이너 안의 `sh`가 풀기 때문에 `ps`나 로그에 비밀번호가 나오지 않는다. `MYSQL_PWD`는 `mysqldump`가 읽는 환경변수라 명령줄에 `-p…`를 쓸 필요가 없다. 최근 7개만 남긴다.
- 롤백 준비: 교체 전에 실행 중 이미지를 `docker tag <ID> …:previous`로 남긴다. 실패하면 `previous`를 `:release`로 되돌려 `compose up -d`를 다시 한다.
- 헬스체크(`wait_healthy`): 5초마다 (a) backend 컨테이너 `Health.Status == healthy` (b) web 컨테이너 실행 중 (c) `compose exec backend curl /api/health` 성공을 모두 본다. 최대 120초.
- 같은 실패 이미지 재시도 방지: 실패 시 `/var/lib/fitroute-update/failed-images`에 새 이미지 ID 쌍을 적고, 다음에 같은 쌍이 오면 조용히 넘어간다.
- 스키마 주석: 스크립트 머리말에 "DB 스키마는 최초 1회만 적용되므로 자동 반영되지 않는다"를 적었다.

systemd 용어: `service`(oneshot)는 "한 번 실행하고 끝나는 작업", `timer`는 그 작업을 일정 간격으로 호출하는 유닛이다. `OnBootSec=2min`은 부팅 2분 뒤 첫 실행, `OnUnitActiveSec=3min`은 서비스가 마지막으로 시작한 뒤 3분마다 다시 실행한다. cron 대신 쓴 이유는 로그가 journald에 남고 `systemctl list-timers`로 다음 실행을 볼 수 있기 때문이다.

## 검증

| 확인 | 결과 |
|---|---|
| `docker compose config`(더미 환경변수) | 통과. 기본값에서 `ghcr.io/juhyung1/final_pjt-{backend,web}:release`, `GHCR_OWNER=x APP_TAG=sha-abc1234`에서 `ghcr.io/x/final_pjt-…:sha-abc1234` 렌더링 확인 |
| `compose.offline.yml` 겹침 | 통과. backend 이미지만 `jobslab-backend:<IMAGE_TAG>`로 바뀌고 `IMAGE_TAG`가 없으면 기존처럼 필수 변수 오류 |
| `deploy.yml`, `pr-validation.yml`, `compose.production.yml` YAML 파싱 | 통과(Python `yaml`). `pr-validation.yml`의 `on` 키에 `workflow_call` 포함 확인 |
| `actionlint` | 미실행. 설치되어 있지 않고 도구 이미지 다운로드가 허용되지 않았다 |
| `bash -n deploy/oci/update.sh` | 통과 |
| `shellcheck` | 미실행(설치되어 있지 않음) |
| 가짜 `docker`/`flock`으로 `update.sh` 분기 실행 | 변경 없음(로그 0바이트), 교체 성공, 헬스체크 실패 후 롤백 성공(실패 ID 기록), 같은 실패 이미지 재시도 안 함, 롤백도 실패 시 수동 확인 로그를 확인. 실제 Docker·MySQL·systemd 동작은 아님 |
| 실제 Actions 실행·GHCR 푸시·VM 설치·교체·롤백 | 미실행(PR 머지와 `release/deploy` 생성 이후) |

`deploy/.env`는 `.gitignore`의 `.env`가 막고 `deploy/.env.example`은 `!.env.example` 예외로 포함됨을 `git check-ignore`로 확인했다.

## 면접에서 설명하기

각 항목은 쉬운 말로 3~5줄이다. 실제 배포에서 겪은 일은 [시행착오 기록](../troubleshooting/2026-12-10-oracle-배포-시행착오.md)과 연결된다.

**Docker 이미지 · 컨테이너 · 볼륨**
이미지는 앱과 실행 환경을 묶어 둔 읽기 전용 설계도이고, 컨테이너는 그 이미지를 실제로 실행한 프로세스다. 컨테이너를 지우고 다시 만들면 안의 파일은 사라지지만, 볼륨(`mysql-data`, `uploads`)은 컨테이너 밖에 따로 있어 데이터가 남는다. 이번 배포에서 `compose down` 후 `up` 뒤에도 일정이 남은 것은 DB가 볼륨에 있었기 때문이다. 그래서 이미지를 교체해도 데이터는 유지되고, 반대로 DB 구조는 이미지가 아니라 볼륨 안에 있으므로 이미지를 바꾼다고 바뀌지 않는다.

**왜 pull 배포인가**
push 방식은 GitHub 러너가 서버에 SSH로 들어와야 해서 SSH를 모두에게 열어야 한다. 러너 IP가 매번 바뀌기 때문이다. pull 방식은 서버가 밖으로 나가서 이미지를 가져오므로 서버에 새 포트를 열 필요가 없고, 서버 비밀이 GitHub에 올라가지 않는다. 대가는 최대 약 3분의 반영 지연이다. self-hosted runner는 1GB VM에서 상시 메모리를 쓰는 것이 부담이라 제외했다.

**GHCR와 이미지 태그**
GHCR(GitHub Container Registry)은 GitHub 안에서 도커 이미지를 보관하는 저장소다. 이미지에는 `sha-<커밋>` 태그와 `release` 태그를 함께 붙인다. `release`는 최신을 가리키는 움직이는 이름이고, `sha-…`는 커밋 하나에 고정된 이름이라 정확히 그 버전으로 되돌릴 수 있다. 새 패키지는 기본이 private이라 공개 전환이나 읽기 토큰이 필요하다.

**헬스체크 기반 롤백**
"컨테이너가 떴다"와 "앱이 정상이다"는 다르다. 그래서 컨테이너가 healthy가 되고 내부 `/api/health`가 응답할 때까지 120초 기다린다. 통과하지 못하면 교체 직전에 `:previous`로 태그해 둔 이전 이미지로 다시 띄운다. 실패한 이미지 ID는 기록해 같은 이미지는 다시 시도하지 않는다(서비스가 3분마다 끊기는 것을 막기 위해). 한계는 DB 변경까지 되돌리지는 못한다는 점이다.

**Let's Encrypt IP 인증서와 SNI**
도메인이 없어도 Let's Encrypt가 IP 주소용 단기(약 6일) 인증서를 발급해 주어 경고 없는 HTTPS를 쓸 수 있다. Caddy가 `shortlived` 프로필로 자동 발급·갱신한다(발급에 약 5초). 다만 브라우저는 IP로 접속하면 서버 이름(SNI)을 보내지 않아 Caddy가 어떤 인증서를 줄지 몰라 TLS internal error가 났다. 전역 옵션 `default_sni`에 IP를 지정해 해결했다.

**방화벽 두 겹**
Oracle은 클라우드 쪽 보안 목록(네트워크 수준)과 VM 안의 iptables(OS 수준)가 따로 있고 둘 다 열어야 포트가 열린다. 보안 목록만 열면 VM이 패킷을 버린다. 최종적으로 22(작업 PC `/32`)·80·443만 열고 3306·8080은 닫았다. 한 겹이 실수로 열려도 다른 겹이 막는 방어 계층(defense in depth) 효과도 있다.

**1GB 환경 대응**
빌드(Gradle·Node)는 메모리가 많이 들어 서버에서 하지 않고 Actions에서 한다. VM은 완성된 이미지를 받아 실행만 한다. 그래도 기동 직후 여유 메모리가 약 25MB라 4GB 스왑을 추가했다(스왑은 디스크를 메모리 대신 쓰므로 느리다). 그래서 부하가 많은 서비스에는 맞지 않다는 한계를 문서에 적었다.

**CSRF 쿠키 재발급**
CSRF는 로그인한 사용자 브라우저가 다른 사이트의 요청에 속아 상태를 바꾸는 공격이고, 서버가 준 토큰을 요청마다 함께 보내게 해 막는다. 이 앱은 로그인할 때 CSRF 쿠키를 새로 발급한다. 그래서 로그인 직후 `/api/auth/csrf`로 토큰을 다시 받아야 하는데, 검증 스크립트가 이전 토큰을 쓰다 403이 났다. 앱 버그가 아니라 검증 절차의 문제였다.

**시드 SQL이 최초 한 번만 도는 이유**
MySQL 공식 이미지는 데이터 폴더가 비어 있을 때만 `/docker-entrypoint-initdb.d`의 SQL을 실행한다. 볼륨에 데이터가 있으면 건너뛴다. 이는 실수로 운영 데이터를 덮어쓰지 않게 하는 안전장치이지만, 스키마를 바꾼 이미지를 올려도 DB는 그대로라는 뜻이다. 그래서 스키마 변경 배포는 마이그레이션 SQL을 수동으로 적용하고 사전 백업을 하도록 정했고, 도구(Flyway) 도입은 팀 합의 사항으로 남겼다.

## 영향 범위

- 앱 코드·API·DB 스키마는 바꾸지 않았다.
- `pr-validation.yml`의 PR 검증이 `release/deploy`를 대상으로 하는 PR에도 돈다. 다른 워크플로(`codex-*`, `auto-issue`)는 수정하지 않았다.
- 서버 설치 전에는 동작하지 않으며, 머지만으로는 배포되지 않는다(`release/deploy` 브랜치가 생기고 서버에 타이머를 설치해야 한다).

## 추가: DB 마이그레이션 자동 적용 (2026-12-10)

| 파일 | 역할 |
|---|---|
| `backend/Dockerfile`, `backend/.dockerignore` | `backend/migrations/*.sql`을 이미지의 `/app/migrations`에 넣는다 |
| `deploy/oci/migrate.sh`(신규) | 이미지에서 파일을 꺼내 `schema_migrations`에 없는 것만 이름 순서로 실행하고 기록한다 |
| `deploy/oci/update.sh` | 백업 직후·교체 직전에 `migrate.sh`를 호출한다. 실패하면 교체를 중단하고 실패 이미지를 기록한다 |
| `deploy/oci/tests/migrate.test.sh`(신규) | 실제 MySQL 8.4 컨테이너로 13개 시나리오 검증 |
| `backend/migrations/README.md`(신규) | 팀 작성 규칙 |

핵심: `update.sh`의 `if ! bash migrate.sh <이미지>; then 교체 중단` — 마이그레이션이 앱 교체보다 먼저이므로 새 앱이 시작할 때 필요한 칸이 이미 있다. Codex 리뷰 반영으로 `-- depends-on:` 순서 지정, 기준선 초기화의 트랜잭션·완료 표지, 적용 기록 조회 실패 시 중단을 더했다(트러블슈팅 참고). 검증: 옛 스키마(경험 제목·회고 링크 칸이 없던 시점)에서 시작해 두 칸이 자동으로 추가되고, 재실행은 아무것도 하지 않으며, 실패 파일은 기록되지 않고 뒤 파일도 실행되지 않는 것을 확인했다. 실서버 적용은 병합·배포 후 확인한다.

면접 설명: "DB 스키마 버전 관리를 Flyway 같은 도구 대신 팀이 쓰던 SQL 파일 규칙에 맞춘 경량 러너로 자동화했다. 적용 기록 표로 한 번만 실행하게 하고, 백업 → 마이그레이션 → 앱 교체 → 헬스체크 순서로 두어 실패하면 앱을 바꾸지 않는다. DDL은 되돌릴 수 없어 추가 위주(expand) 규칙을 두었다."
## 2026-12-11 개발 마감 사전 점검

최신 master의 스키마와 시드 4종을 임시 MySQL 8.4 빈 DB에서 초기화했다. 테이블 43개, 직무 4개, 공고 40개, 요구 349개, 기술 125개, 별칭 117개, QA 기준선 7개를 확인했다. 기존 로컬·운영 DB에는 접속하지 않았으며 기존 DB의 스키마와 이력이 동일한지는 확인하지 못했다.

OCI 자동 마이그레이션의 첫 실행은 이미 DB에 반영된 마지막 파일명을 `MIGRATION_BASELINE`으로 요구한다. 이 값을 잘못 정하면 실제 적용하지 않은 변경을 적용된 것으로 기록할 수 있으므로 `deploy/.env.example`에 기본값 없이 확인 안내만 추가했다. 운영 DB의 적용 이력을 확인해 지정하는 단계는 미실행이다. 시드 목록에 빠져 있던 별칭 시드도 `data/README.md`에 추가했다.

| 날짜 | 지표 | 변경 전 | 측정값 | 조건 | 측정 방법 | 구분 | 근거 |
|---|---|---|---|---|---|---|---|
| 2026-12-11 | 빈 DB 초기 데이터 | 미측정 | 테이블 43, 직무 4, 공고 40, 요구 349, 기술 125, 별칭 117, QA 기준선 7 | 임시 MySQL 8.4, schema.sql과 Compose 초기 시드 순서 | 초기화 후 각 테이블 COUNT | 사전 | 이 기록 |
