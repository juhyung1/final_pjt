# release/deploy 갱신 시 자동 점검·이미지 빌드·VM 교체 설계

- 상태 — 채택(구현 완료, PR 대기). 머지 전이며 Actions 실제 실행·서버 설치는 아직이다
- 기록 주체 — inji0212
- 배경 — [무료 서버 운영과 AWS 최종 배포 검증](2026-12-10-무료-운영과-AWS-최종-배포-검증.md)에서 "병합된 커밋을 다시 검증하고 통과한 이미지에 커밋 SHA를 붙여 자동 배포한다"고 합의했다. 이 문서는 그 방식을 어떻게 구현할지 정한 기록이다.
- 구현: [변경 기록](../changes/2026-12-10-release-deploy-자동-배포-구현.md) · 문제 기록: [Oracle 배포 시행착오](../troubleshooting/2026-12-10-oracle-배포-시행착오.md)

## 해결할 문제와 필수 조건

`release/deploy` 브랜치에 코드가 들어오면 사람이 서버에 들어가지 않고도 (1) 자동 점검이 돌고, (2) 통과한 코드로 이미지가 만들어지고, (3) Oracle VM의 실행 이미지가 교체되며, (4) 새 버전이 뜨지 않으면 이전 버전으로 돌아가야 한다.

- 비용 0원. 공개 저장소의 GitHub Actions와 GHCR 무료 범위, Always Free VM 한 대만 쓴다.
- VM은 `VM.Standard.E2.1.Micro`(1 OCPU, 1GB RAM, x86_64)다. 서버에서 이미지를 빌드할 수 없다(시행착오 4번).
- SSH는 작업 PC의 공인 IP `/32`에서만 열려 있다. 이 원칙은 유지한다.
- 비밀 값(DB 비밀번호 등)은 서버 `deploy/.env`에만 있다. Actions에 서버 비밀을 넣지 않는다.

## 전체 흐름

```
release/deploy push
   │
   ▼
GitHub Actions: Deploy Image (deploy.yml)
   ├─ verify  : PR Validation 재사용(백엔드 build+test, 프론트 lint+build)
   └─ publish : (verify 통과 후) backend, web 이미지 빌드 → GHCR 푸시
                태그: sha-<커밋 7자>, release
   │
   ▼   (Actions는 여기서 끝. 서버에 접속하지 않는다)
GHCR (ghcr.io/<owner>/final_pjt-backend, final_pjt-web)
   ▲
   │  3분마다 pull + 비교
Oracle VM: systemd timer → update.sh
   ├─ 실행 중 이미지와 같으면 종료
   ├─ 다르면 mysqldump 백업 → :previous 태그 → compose up -d
   ├─ 120초 안에 /api/health + healthy 확인
   └─ 실패하면 :previous 로 되돌려 재기동, 실패 이미지는 다시 시도하지 않음
```

## 비교한 선택지

### 1. 배포 트리거: push 배포 vs pull 배포 vs self-hosted runner

| 선택지 | 방식 | 장점 | 단점·이 프로젝트에서의 문제 |
|---|---|---|---|
| A. push 배포 | Actions가 VM에 SSH로 접속해 명령 실행 | 즉시 반영, 구조가 단순 | 러너(GitHub 서버)의 IP가 매번 바뀐다. 접속시키려면 SSH를 `0.0.0.0/0`으로 열어야 해서 작업 PC `/32` 제한 원칙과 충돌한다. SSH 개인 키를 GitHub Secrets에 넣어야 한다 |
| B. pull 배포(채택) | Actions는 이미지만 올리고, VM이 주기적으로 가져가 교체 | 인바운드 포트를 열 필요가 없다(VM이 밖으로 나가는 연결만 한다). 서버 비밀이 GitHub에 없다 | 반영이 최대 약 3분 늦다. VM 쪽에 스크립트·타이머를 유지해야 한다 |
| C. self-hosted runner | VM에 Actions 러너를 설치해 VM 안에서 배포 작업 실행 | 즉시 반영, 서버 안에서 실행되어 SSH 불필요 | 러너 프로세스가 상시 메모리를 쓴다. 1GB VM은 기동 직후 여유 메모리가 약 25MB였다(측정, 시행착오 4번). 공개 저장소에서는 외부 PR이 러너에서 코드를 실행할 위험도 관리해야 한다 |

B를 채택했다. 판단 기준은 "SSH `/32` 원칙을 깨지 않는가"와 "1GB에서 돌아가는가"였다. A는 첫 기준에서, C는 둘째 기준에서 탈락한다. 비용은 B가 가장 낮다.

### 2. 이미지를 어디서 만들고 보관하나

| 선택지 | 결과 |
|---|---|
| VM에서 직접 빌드 | 1GB로 불가능(Gradle·Node 빌드). 제외 |
| 로컬 PC에서 빌드해 `docker save`/SSH 전송(이번 첫 배포에서 실제로 한 방식) | 동작함. 사람이 해야 하고 PC 환경에 따라 결과가 달라질 수 있다. 시행착오 1번(뒤처진 로컬 master)도 이 방식에서 나왔다 |
| Actions에서 빌드 → GHCR 보관(채택) | 빌드 소스가 항상 원격 커밋이다. 이미지 태그에 커밋 SHA를 남길 수 있어 되돌릴 수 있다. GHCR는 GitHub 계정만 있으면 되고 별도 가입이 없다 |

감수하는 점: 새 GHCR 패키지의 기본 가시성은 private이다(GitHub 문서 기준이며 이 저장소에서의 실제 동작은 첫 푸시 후 확인해야 한다). VM이 가져가려면 패키지를 public으로 바꾸거나 읽기 전용 토큰으로 `docker login`해야 한다.

### 3. DB 마이그레이션 도구(Flyway 등) 도입 여부

| 선택지 | 판단 |
|---|---|
| 지금 Flyway 도입 | 스키마 변경이 배포로 자동 반영되는 장점이 있다. 그러나 현재 DB는 루트 `schema.sql`을 빈 DB에 한 번 적용하는 구조이고, 이를 마이그레이션 파일 체계로 바꾸는 것은 팀 전체의 데이터 구조·테스트 방식(H2 테스트 포함)에 영향을 주는 결정이다. 혼자 정할 수 없다 |
| 도입하지 않고 수동 절차 + 사전 백업(처음 채택, 아래 후속 결정으로 대체) | 스키마가 바뀌는 PR은 운영용 변경 SQL을 따로 쓰고 배포 직전에 수동 백업을 한다. 업데이터는 이미지가 바뀔 때마다 자동으로 `mysqldump`를 먼저 만든다 |

감수하는 점: 스키마가 바뀐 코드를 자동 배포하면 앱이 새 컬럼을 기대하는데 DB는 그대로라서 헬스체크가 실패하고 롤백된다. 안전하게 막히지만 "배포가 자동으로 안 된다"는 뜻이다(시행착오 1번에서 실제로 스키마·시드가 바뀐 코드를 올리려면 볼륨을 새로 만들어야 했다).

### 4. 자동 배포 vs 승인 후 배포

| 선택지 | 판단 |
|---|---|
| `release/deploy`에 들어가면 곧바로 배포(채택) | 사람의 승인 지점은 `master → release/deploy` PR 병합이다. 이 브랜치를 보호하면 별도 승인 단계 없이도 배포 시점을 사람이 정한다. 추가 설정이 없다 |
| GitHub Environments의 수동 승인 추가 | 병합 후에 한 번 더 확인할 수 있다. 팀이 승인자를 정해야 하고, 이 저장소에서의 설정·요금 조건은 확인하지 않았다(미확인) |

처음에는 첫 번째로 시작하고, 배포 사고가 나거나 팀이 원하면 두 번째를 추가한다.

### 5. 공인 IP 고정(예약 IP)

VM을 새로 만들면 공인 IP가 바뀌고 IP 인증서와 접속 주소도 바뀐다. OCI에 예약 공인 IP가 있지만 Always Free에서의 무료 여부는 확인하지 않았다(미확인). 이번 범위에서는 도입하지 않고 "VM을 새로 만들면 주소가 바뀐다"를 한계로 둔다.

## 선택하지 않은 세부 사항과 결정 이유

- **롤백 단위**: 서비스마다 직전 이미지 한 세대만 `:previous`로 보관한다. 디스크(부트 볼륨 46.6GB)에는 여유가 있지만 이미지 하나가 약 560MB(backend)라 무한정 쌓지 않는다.
- **같은 실패 이미지 재시도 금지**: 실패한 이미지 ID를 `/var/lib/fitroute-update/failed-images`에 적어, 3분마다 같은 실패를 반복하며 서비스를 끊지 않는다. 새 이미지가 오면 다시 시도한다.
- **헬스체크는 컨테이너 안에서**: 외부 HTTPS가 아니라 `docker compose exec backend curl /api/health`와 컨테이너 `healthy` 상태를 본다. 인증서·방화벽 문제와 앱 문제를 섞지 않기 위해서다.
- **`workflow_dispatch` 보호**: `publish` job은 `release/deploy` 브랜치에서만 실행한다. 다른 브랜치에서 수동 실행해도 `:release` 이미지가 덮이지 않는다.
- **타이머 설정**: `OnBootSec=2min`, `OnUnitActiveSec=3min`. 요청서에는 `Persistent`도 있었으나 이 옵션은 `OnCalendar=` 타이머에서만 의미가 있어 넣지 않았다(부팅 후 `OnBootSec`가 놓친 실행을 대신한다).
- **기존 워크플로와의 충돌**: `codex-auto-merge`·`codex-review-*`는 base가 `master`인 PR을 대상으로 코드에서 확인했고, `auto-issue`는 base와 무관하게 PR 병합 시 실행된다(코드 읽기 확인, 실제 동작은 미실행). 새 `deploy.yml`은 push 이벤트이므로 PR 기반 자동 병합 판정(`event == pull_request`인 `pr-validation.yml` 실행만 봄)에 영향을 주지 않는다.

## 감수하는 한계

- 단일 VM이다. VM이 사라지면 서비스도 멈춘다. 백업은 같은 VM의 `~/fitroute-backups/`에 있어 VM 장애에는 대비되지 않는다(외부 보관은 하지 않았다).
- 메모리 1GB. 교체 중에는 스왑(4GB 추가)에 의존하고 기동 직후 여유 메모리는 약 25MB였다. 이미지 교체 시 접속이 수십 초 끊긴다.
- 반영 지연: 빌드 시간 + 최대 약 3분(폴링 주기).
- DB 스키마 변경은 `backend/migrations`의 SQL이 자동 반영된다(후속 결정). 자동 롤백은 이미지만 되돌리고 DB 스키마·데이터는 되돌리지 않는다.
- Actions는 서버가 실제로 새 이미지로 바뀌었는지 알지 못한다(pull 구조의 특성). 배포 결과는 VM 로그(`/var/log/fitroute-update.log`)에서 확인한다.

## 검증

- `docker compose config`로 `compose.production.yml`의 이미지 이름이 `GHCR_OWNER`·`APP_TAG` 값에 따라 `ghcr.io/<owner>/final_pjt-{backend,web}:<tag>`로 렌더링됨을 확인했다. 기존 `deploy/compose.offline.yml`을 겹쳐도 backend 이미지만 덮어쓰고 충돌하지 않는다.
- 워크플로 두 개는 Python `yaml`로 파싱만 확인했다. `actionlint`는 이 환경에서 실행하지 못했다(설치되어 있지 않고 도구 다운로드가 허용되지 않음). GitHub에서의 실제 실행은 미검증이다.
- `update.sh`는 `bash -n` 문법 검사를 통과했다. `shellcheck`는 설치되어 있지 않아 실행하지 못했다. 가짜 `docker`/`flock` 명령으로 "변경 없음 → 조용히 종료", "새 이미지 → 백업·교체 성공", "헬스체크 실패 → 롤백 성공 → 같은 이미지 재시도 안 함", "롤백도 실패 → 수동 확인 로그" 네 가지 분기를 따라가 보았다. 실제 Docker·MySQL·systemd에서의 실행은 미검증이다.

## 미확인 항목

- GHCR 새 패키지의 실제 기본 가시성과, 소스 라벨 연결 시 저장소 권한 상속 여부.
- Actions의 `type=gha` 캐시가 백엔드 Gradle 빌드에서 얼마나 시간을 줄이는지(측정하지 않음).
- OCI 예약 공인 IP의 무료 여부.
- `mysqldump` 백업에서의 복원(복원 절차는 실행해 보지 않았다).
- 1GB VM에서 `docker pull` 중 메모리 부족(OOM)이 발생하는지.

## 팀과 정할 것

1. **패키지 가시성(juhyung1)**: 저장소 소유자가 첫 푸시 이후 GHCR 패키지 두 개(`final_pjt-backend`, `final_pjt-web`)를 public으로 바꾸면 VM에 토큰이 필요 없다. private으로 두면 읽기 전용 토큰으로 VM에서 `docker login ghcr.io`를 해야 한다. 이미지에 `.env`·키가 없음은 확인했지만(보안 점검) 컴파일된 앱(jar, 프론트 빌드 결과)은 포함된다.
2. **DB 마이그레이션**: 팀의 기존 `backend/migrations` 방식을 자동 적용하기로 했다(후속 결정). 팀은 규칙(적용된 파일 수정 금지, 칸·표 추가 위주)만 지키면 된다. Flyway 도입은 필요해지면 다시 논의한다.
3. **배포 승인 여부**: `release/deploy` 브랜치 보호(PR 필수, 승인자)와 Environments 수동 승인을 둘지.
4. **브랜치 운영**: `master`에서 `release/deploy`로 언제, 누가 PR을 올리는지. 이 PR을 머지한 뒤 브랜치를 만든다.

## 후속 결정: DB 스키마 변경 자동 반영 (2026-12-10)

처음에는 "자동 반영하지 않고 수동 절차"로 정했으나, 사용자가 스키마 변경도 배포 때 자동 반영되길 원해 대체했다.

| 선택지 | 판단 |
|---|---|
| Flyway/Liquibase 도입 | 표준 도구라 설명하기 좋다. 하지만 Spring 의존성 추가, 기존 DB 기준선 처리, `schema.sql`(빈 DB 초기화·테스트가 사용)과 마이그레이션 이중 관리, 모든 팀원 작업 방식 변경이 필요하다. 팀 합의 없이 백엔드 구조를 바꾸는 범위다. |
| 스키마 파일 diff로 자동 ALTER 생성 | 이름 변경·삭제·데이터 이동을 안전하게 판단할 수 없어 데이터가 손상될 수 있다. 채택하지 않았다. |
| 팀의 기존 `backend/migrations/날짜-이름.sql`을 서버가 자동 적용(채택) | 팀이 이미 PR마다 쓰던 파일을 그대로 쓴다. 앱 코드·팀 작업 방식은 바꾸지 않는다. 적용 기록 표(`schema_migrations`)를 두고 이름 순서로 한 번씩만 실행한다. |

구현: 백엔드 Dockerfile이 `migrations/`를 이미지에 넣고(앱 버전과 같이 움직임), `deploy/oci/migrate.sh`가 "백업 직후·앱 교체 직전"에 실행한다. 실패하면 앱을 교체하지 않는다. 기준선(`MIGRATION_BASELINE`)으로 이미 반영된 파일을 건너뛴다.

한계: MySQL DDL은 트랜잭션으로 되돌릴 수 없어 파일 중간 실패 시 일부 적용 상태로 멈추고 사람이 백업으로 복구한다. 앱 롤백은 스키마를 되돌리지 않으므로 마이그레이션은 칸·표 추가 위주로 쓴다. 시드 데이터는 자동 갱신하지 않는다. 백업 복원 절차와 실서버 첫 자동 적용은 아직 검증하지 못했다.
