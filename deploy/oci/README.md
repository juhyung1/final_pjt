# Oracle VM 자동 업데이터

`release/deploy` 브랜치가 갱신되면 GitHub Actions(`.github/workflows/deploy.yml`)가 검증과 이미지 빌드를 마치고 GHCR(`ghcr.io`)에 이미지를 올린다. 이 폴더의 스크립트는 VM이 3분마다 GHCR를 확인해서 새 이미지를 가져와 교체하는 부분이다. Actions는 서버에 접속하지 않는다.

설계 이유와 대안 비교는 [결정 기록](../../docs/inji0212/decisions/2026-12-10-release-deploy-자동-배포-설계.md), 구현 설명은 [변경 기록](../../docs/inji0212/changes/2026-12-10-release-deploy-자동-배포-구현.md)에 있다.

| 파일 | 역할 |
|---|---|
| `update.sh` | pull → 비교 → 백업 → 교체 → 헬스체크 → 실패 시 롤백 |
| `fitroute-update.service` | `update.sh`를 한 번 실행하는 systemd 서비스(oneshot) |
| `fitroute-update.timer` | 부팅 2분 뒤 시작, 이후 3분마다 위 서비스를 실행 |
| `backup.sh` · `fitroute-backup.service` · `fitroute-backup.timer` | 매일 한국 시간 03:00 DB 일일 백업(로컬 7개). [로그·백업 보관](#로그백업-보관) |
| `offsite-backup.sh` | 백업 파일을 OCI Object Storage 에 올리고 오래된 것을 지움(선택 기능) |

## 설치 (서버에서 한 번)

아래는 서버의 프로젝트 폴더가 `/home/ubuntu/fitroute`라고 가정한다. 다르면 서비스 파일의 경로를 고친다.

1. 이 PR이 반영된 `compose.production.yml`, `deploy/.env.example`, `deploy/oci/` 폴더를 서버의 같은 상대 경로로 복사한다(서버에 저장소 클론이 없으면 `scp`로).
2. `deploy/.env`에 아래 두 줄을 더한다. 둘 다 비밀이 아니며, 없으면 기본값(`juhyung1`, `release`)을 쓴다.
   ```
   GHCR_OWNER=juhyung1
   APP_TAG=release
   ```
3. 이미지 패키지가 private이면 서버에서 GHCR에 로그인해야 한다. **토큰은 사용자가 직접 입력한다.** 읽기 전용(`read:packages`) 권한만 있는 토큰을 쓴다. 서비스가 root로 실행되므로 root로 로그인한다.
   ```bash
   sudo docker login ghcr.io -u <GitHub 사용자 이름>
   # 비밀번호 입력 칸에 토큰을 붙여 넣는다(명령줄·셸 기록에 남기지 않는다)
   ```
   패키지를 public으로 바꾸면 로그인이 필요 없다(GitHub 패키지 설정에서 변경).
4. 스크립트에 실행 권한을 주고 systemd에 등록한다.
   ```bash
   cd /home/ubuntu/fitroute
   chmod +x deploy/oci/update.sh deploy/oci/backup.sh deploy/oci/offsite-backup.sh
   sudo cp deploy/oci/fitroute-update.service deploy/oci/fitroute-update.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now fitroute-update.timer
   ```
5. 처음 한 번은 직접 실행해 결과를 본다. 지금 실행 중인 컨테이너가 로컬에서 옮겨 온 이미지라면 이때 GHCR 이미지로 교체된다(백업을 먼저 만든다).
   ```bash
   sudo systemctl start fitroute-update.service
   sudo tail -n 20 /var/log/fitroute-update.log
   ```

## 확인

```bash
systemctl list-timers fitroute-update.timer      # 다음 실행 시각
sudo tail -f /var/log/fitroute-update.log        # 변경이 있을 때만 줄이 생긴다
journalctl -u fitroute-update.service -n 50      # 로그 파일을 열지 못한 경우 등 스크립트 바깥 오류
ls -lh ~/fitroute-backups/                       # DB 백업(배포 직전 fitroute-* 7개 + 일일 daily-* 7개)
docker compose --env-file deploy/.env -f compose.production.yml ps
```

배포된 커밋은 `curl -s https://<서버 IP>/api/health` 응답의 `commit`(7자리)으로 본다. 공개 저장소의 커밋 해시라 노출돼도 괜찮다.

변경이 없으면 로그에 아무것도 남지 않는다. 이것이 정상이다.

## 수동 롤백

자동 롤백은 새 이미지가 헬스체크를 통과하지 못할 때만 동작한다. 통과는 했지만 화면·기능이 잘못된 경우에는 사람이 되돌린다. 로컬 `:previous` 태그로 되돌리기만 하면 3분 뒤 타이머가 GHCR의 `:release`(문제의 이미지)를 다시 가져오므로, **태그를 고정**한다.

1. GitHub Actions 요약이나 GHCR 패키지 페이지에서 되돌릴 커밋의 `sha-<7자리>` 태그를 확인한다.
2. 서버 `deploy/.env`의 `APP_TAG=release`를 `APP_TAG=sha-<7자리>`로 바꾼다.
3. `sudo systemctl start fitroute-update.service`를 실행한다. 같은 흐름(백업 → 교체 → 헬스체크)으로 그 커밋의 이미지가 올라간다.
4. 원인을 고친 새 커밋이 `release/deploy`에 올라가면 `APP_TAG=release`로 되돌린다.

급하면 타이머를 멈추고 직접 올릴 수도 있다.
```bash
sudo systemctl stop fitroute-update.timer
docker image ls --format '{{.Repository}}:{{.Tag}} {{.ID}}' | grep final_pjt
docker tag ghcr.io/juhyung1/final_pjt-backend:previous ghcr.io/juhyung1/final_pjt-backend:release
docker tag ghcr.io/juhyung1/final_pjt-web:previous ghcr.io/juhyung1/final_pjt-web:release
docker compose --env-file deploy/.env -f compose.production.yml up -d --no-build --pull never
# 원인을 해결한 뒤 sudo systemctl start fitroute-update.timer
```

## DB 스키마를 바꾸는 배포 (자동 반영)

`backend/migrations/YYYY-MM-DD-이름.sql` 파일은 배포할 때 서버가 자동으로 한 번씩 실행한다. 규칙은 [backend/migrations/README.md](../../backend/migrations/README.md)에 있다.

흐름: 새 이미지 감지 → **DB 백업** → `migrate.sh`가 이미지의 `/app/migrations`에서 아직 적용하지 않은 파일을 이름 순서로 실행(`schema_migrations` 표에 기록) → 앱 교체 → 헬스체크.

- 마이그레이션이 실패하면 앱은 **교체하지 않고** 현재 버전이 그대로 돈다. 실패한 이미지는 기록해 3분마다 재시도하지 않는다. 새 이미지가 오면 다시 시도한다. 로그(`/var/log/fitroute-update.log`)에 실패한 파일 이름과 백업 위치가 남는다.
- MySQL의 DDL(ALTER·CREATE)은 되돌릴 수 없어 파일 하나가 중간에 실패하면 일부만 적용된 채 멈출 수 있다. 그때는 백업으로 사람이 복구한다(복원 절차는 아직 실제로 해 보지 않았다).
- 앱을 롤백해도 스키마는 되돌리지 않는다. 그래서 마이그레이션은 "칸·표 추가"처럼 옛 앱도 동작하는 변경으로 쓴다. 칸 삭제·이름 변경은 두 번에 나눠(먼저 새 칸 추가, 앱이 안 쓰게 된 뒤 삭제) 배포한다.
- **첫 설치 때 한 번**: `deploy/.env`에 `MIGRATION_BASELINE=<이미 반영된 마지막 파일 이름>`을 적는다. 그 파일까지는 "이미 적용됨"으로만 기록하고 실행하지 않는다. (빈 DB는 `schema.sql`로 만들어져 그 시점까지의 파일이 이미 들어 있다.) `schema_migrations` 표가 생긴 뒤에는 쓰이지 않는다.
- 실행 순서는 이름 순서이고, 선행 관계는 파일 맨 위 `-- depends-on:` 헤더로 정한다. 기준선 기록은 한 트랜잭션으로 넣고 완료 표지 행(`__initialized__`)을 남긴다. 표지 없이 기록만 일부 있으면 자동으로 이어 가지 않고 멈춘다. 적용 기록을 읽지 못해도 멈춘다.
- 시드 데이터(`data/seed`)는 자동으로 다시 넣지 않는다. 시드를 바꿔야 하면 데이터 변경 SQL을 마이그레이션 파일로 만든다.
- 로컬 검증: `bash deploy/oci/tests/migrate.test.sh` (docker 필요. 실제 MySQL 8.4에서 13개 시나리오를 돌린다.)
- 수동 백업이 필요하면:
  ```bash
  cd /home/ubuntu/fitroute
  docker compose --env-file deploy/.env -f compose.production.yml exec -T mysql \
    sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --routines --triggers jobslab' \
    | gzip > ~/fitroute-backups/manual-$(date +%Y%m%d-%H%M%S).sql.gz
  ```

## 커리어넷 직무 설명 동기화 (최초 1회)

직무 상세의 커리어넷 설명은 서버가 **시작할 때만** 받아 `job_role_external`에 저장한다(기본 꺼짐). 한 번 저장되면 DB에 남아 계속 쓰이므로 매번 켤 필요는 없다. 실행당 외부 호출은 직무 4건이라 4번이고, 다시 돌려도 같은 행을 덮어쓸 뿐 중복되지 않는다. 키가 없거나 호출이 실패해도 서버는 정상으로 뜬다.

1. 이 설정(`CAREERNET_SYNC_ON_STARTUP` 전달)이 들어간 PR이 병합되어 서버에 배포됐는지 확인한다.
2. 서버 `deploy/.env`에 `CAREERNET_API_KEY`가 채워져 있는지 확인하고(값은 출력하지 않는다), `CAREERNET_SYNC_ON_STARTUP=true`를 적는다.
3. backend 컨테이너를 **다시 만든다**. `restart`는 환경 변수를 다시 읽지 않는다.
   ```bash
   cd /home/ubuntu/fitroute
   docker compose --env-file deploy/.env -f compose.production.yml up -d --no-build --pull never backend
   ```
4. 로그에서 결과 줄을 확인한다. 정상은 `성공 4건 [1, 2, 3, 4], 실패 0건 []`이다. 키가 비었으면 `CAREERNET_API_KEY 가 비어 있어 ... 건너뜁니다`가 나온다.
   ```bash
   docker compose --env-file deploy/.env -f compose.production.yml logs backend | grep "커리어넷"
   ```
5. `GET /api/job-roles/1` 응답의 `careerNet`에 `jobName`·`summary`·`syncedAt`이 있는지 확인한다.
6. 확인되면 `.env`를 `CAREERNET_SYNC_ON_STARTUP=false`로 되돌리고 3번처럼 backend를 다시 만든다. 켜 둬도 시작할 때마다 4번 호출할 뿐 해롭지 않다.

실패하거나 값이 비면 `careerNet`이 `null`이고 화면은 커리어넷 카드를 숨긴 채로 둔다. 이 경우 다른 조치는 필요 없다.

## 서버 파일 최신화 절차

자동 배포는 컨테이너 **이미지만** 바꾼다. `compose.production.yml`, `deploy/.env.example`, `deploy/oci/`의 스크립트·systemd 단위 파일은 서버에 직접 복사해야 바뀐다. 이 파일들이 바뀐 PR이 병합될 때마다 아래를 한다. (12/10 이후 복사하지 않아 커리어넷 동기화와 백업이 안 돈 사례: [트러블슈팅](../../docs/inji0212/troubleshooting/2026-12-15-서버-파일-미갱신과-커리어넷-동기화.md))

1. 서버 파일을 백업한다.
   ```bash
   cd /home/ubuntu/fitroute
   mkdir -p .bak-$(date +%Y%m%d)
   cp -r compose.production.yml deploy .bak-$(date +%Y%m%d)/
   ```
2. 바뀐 파일을 로컬에서 서버로 복사한다(처음 설치 때와 같은 방식, [설치](#설치-서버에서-한-번) 1번). 새 스크립트에는 실행 권한을 준다.
   ```bash
   chmod +x deploy/oci/*.sh
   ```
3. 문법을 확인한다. 출력이 없으면 정상이다. 값이 화면에 찍히는 `docker compose config`(`-q` 없이)는 쓰지 않는다.
   ```bash
   docker compose --env-file deploy/.env -f compose.production.yml config -q
   ```
4. 바뀐 서비스만 다시 만든다. compose·환경변수가 바뀐 경우 `restart`는 새 값을 읽지 않는다. 서비스 이름을 지정해도 **설정이 바뀐 의존 서비스(예: mysql)는 함께 다시 만들어진다**(12/15 실제로 일어남). 먼저 무엇이 다시 만들어질지 본다:
   ```bash
   docker compose --env-file deploy/.env -f compose.production.yml up -d --no-build --pull never --dry-run backend
   docker compose --env-file deploy/.env -f compose.production.yml up -d --no-build --pull never backend
   ```
5. 환경변수가 컨테이너까지 닿았는지 **이름과 글자 수만** 본다(값 출력 금지).
   ```bash
   docker compose --env-file deploy/.env -f compose.production.yml exec -T backend sh -c \
     'for n in CAREERNET_API_KEY PUBLIC_DATA_SERVICE_KEY CAREERNET_SYNC_ON_STARTUP; do eval v=\$$n; echo "$n ${#v}"; done'
   ```
   글자 수가 0이면 `.env`에 없거나 compose에 전달 줄이 없는 것이다. `.env`는 한 줄씩 입력하거나 nano로 고친다(여러 줄을 붙여넣으면 `read`가 다음 줄을 먹는다).
6. 새 systemd 단위 파일(`*.service`, `*.timer`)이 생겼으면 sudo로 등록한다. 기존 배포 타이머는 건드리지 않는다.
   ```bash
   sudo cp deploy/oci/fitroute-backup.service deploy/oci/fitroute-backup.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now fitroute-backup.timer
   systemctl list-timers | grep fitroute
   ```
7. 일회성 설정은 [커리어넷 동기화](#커리어넷-직무-설명-동기화-최초-1회), 백업은 [로그·백업 보관](#로그백업-보관)을 따른다.

## 로그·백업 보관

### 지금 자동으로 되는 것

| 대상 | 규칙 | 적용 시점 |
|---|---|---|
| 컨테이너 로그(web·backend·mysql) | 서비스마다 `json-file` 10MB x 3개, 최대 30MB. 넘으면 가장 오래된 파일부터 덮어쓴다 | 컨테이너가 다시 만들어질 때(다음 배포 때 `compose up -d`가 설정 변경을 보고 다시 만든다) |
| 배포 직전 DB 백업 | `~/fitroute-backups/fitroute-*.sql.gz` 최근 7개 (기존 동작) | 새 이미지를 배포할 때마다 |
| 일일 DB 백업 | `~/fitroute-backups/daily-*.sql.gz` 최근 7개. 배포가 없는 날에도 쌓인다 | 아래 "서버에서 한 번" 3번으로 타이머를 켠 뒤 매일 03:00(KST) |
| 업데이트 로그 | `/var/log/fitroute-update.log`는 변경이 있을 때만 줄이 생긴다(기존 동작) | - |

그 전에는 로그에 크기 제한이 없어 디스크(OCI 부팅 볼륨)를 서서히 채울 수 있었고, DB 백업은 배포할 때만 만들어졌다.

### 외부 보관(선택): OCI Object Storage

VM 디스크가 망가지면 로컬 백업도 같이 사라진다. 그래서 `OCI_BACKUP_BUCKET`을 설정하면 백업이 만들어질 때마다 같은 OCI 계정의 Object Storage 버킷에도 올린다.

- **opt-in**: `deploy/.env`에 `OCI_BACKUP_BUCKET`이 없으면 아무것도 하지 않는다.
- **배포를 막지 않음**: 업로드가 실패하거나 `oci` CLI가 없으면 로그에 `WARN`만 남기고 계속한다. 로컬 백업은 그대로다.
- **키가 디스크에 없음**: 인스턴스 주체(instance principal)로 인증한다. VM 자체가 "이 VM은 이 버킷에 쓸 수 있다"는 신원이 되므로 API 키·`~/.oci/config`가 필요 없다.
- **보관 개수**: 배포 직전(`deploy`)·일일(`daily`) 종류별로 최신 14개(`OCI_BACKUP_KEEP`)만 남기고 스크립트가 나머지를 지운다. 날짜 기준 수명 규칙(lifecycle)만 쓰면 오래 배포가 없을 때 마지막 백업까지 지워질 수 있어서 개수 기준으로 했다. 목록을 읽지 못하면 아무것도 지우지 않는다.
- 개체 이름: `db/<YYYYMMDD-HHMMSS>-<deploy|daily>.sql.gz`

**비용**: Always Free 범위 안에서는 0원이다. Object Storage는 계정당 20GB(체험 기간이 끝난 Always Free 전용 계정 기준 표준·저빈도·아카이브 합산, 유료 계정은 각 10GB)와 월 API 요청 5만 건이 무료이고, 외부로 나가는 데이터는 월 10TB까지 무료다. 이 기능은 하루 업로드 1건 + 목록 1건 + 삭제 몇 건이라 요청은 월 수백 건이다. 백업 파일 크기는 DB 크기에 달린다(gzip 덤프, 아직 실측하지 않음). 28개 x 파일 크기가 20GB 아래인지만 확인하면 된다.
**비용이 생기는 경우**: 20GB를 넘겨 쌓는 경우(유료 계정이면 초과분 과금), 다른 지역으로 복제하는 등 다른 유료 기능을 켜는 경우. 체험(Free Trial) 중에 20GB를 넘긴 채 체험이 끝나고 업그레이드하지 않으면 **모든 개체가 삭제된다**고 Oracle 문서에 적혀 있다(20GB 이하로 유지하면 해당 없음).

### 서버에서 한 번 (콘솔 + SSH)

비밀은 필요 없다. 아래 값(`<...>`)은 본인 콘솔에서 확인해 넣는다.

**OCI 콘솔**

1. **버킷 만들기**: 메뉴 Storage → Buckets → Create Bucket. 이름은 예를 들어 `fitroute-db-backup`, 기본 표준(Standard) 계층, **Visibility는 Private**(기본값). 만든 뒤 버킷 상세 화면 또는 Buckets 목록 위쪽에서 **Namespace** 값을 적어 둔다.
2. **동적 그룹 만들기**: Identity & Security → Domains → (사용 중인 도메인, 보통 Default) → Dynamic groups → Create dynamic group. 이름은 예를 들어 `fitroute-vm`. 일치 규칙은 아래처럼 VM 한 대만 가리킨다. VM의 OCID는 Compute → Instances → 해당 인스턴스 상세 화면의 OCID 옆 Copy.
   ```
   ANY {instance.id = '<VM의 OCID>'}
   ```
3. **정책 만들기**: Identity & Security → Policies → Create Policy(버킷이 있는 구획에서). 아래 한 줄을 넣는다. 이 버킷의 개체만 올리고·보고·지울 수 있고 버킷 설정은 못 바꾼다. 도메인을 쓰는 계정이면 그룹 이름 앞에 도메인 이름을 붙인다(`dynamic-group <도메인>/fitroute-vm`, 기본 도메인은 `Default/fitroute-vm`).
   ```
   Allow dynamic-group fitroute-vm to manage objects in compartment <구획 이름> where target.bucket.name='fitroute-db-backup'
   ```

**VM (SSH)**

4. **OCI CLI 설치**(서비스가 root로 돌므로 모든 사용자가 쓰는 위치에 설치):
   ```bash
   sudo apt-get install -y python3-venv   # 이미 있으면 건너뜀
   curl -L -o /tmp/oci-install.sh https://raw.githubusercontent.com/oracle/oci-cli/master/scripts/install/install.sh
   sudo bash /tmp/oci-install.sh --accept-all-defaults --install-dir /opt/oci-cli/lib --exec-dir /usr/local/bin --script-dir /opt/oci-cli/scripts
   oci --version
   ```
5. **연결 확인**(인증 정보는 입력하지 않는다. 정책이 반영되기까지 1~2분 걸릴 수 있다):
   ```bash
   oci os object list --auth instance_principal --namespace-name <Namespace> --bucket-name fitroute-db-backup
   ```
   `[]` 또는 개체 목록이 나오면 성공이다. `NotAuthenticated`면 동적 그룹의 OCID, `NotAuthorizedOrNotFound`면 정책 구획·버킷 이름·Namespace를 다시 본다.
6. **`deploy/.env`에 두 줄 추가**(없으면 기능 꺼짐):
   ```
   OCI_BACKUP_BUCKET=fitroute-db-backup
   OCI_BACKUP_NAMESPACE=<Namespace>
   ```
7. **일일 백업 타이머 켜기**(이 PR 이후 한 번):
   ```bash
   cd /home/ubuntu/fitroute
   chmod +x deploy/oci/backup.sh deploy/oci/offsite-backup.sh
   sudo cp deploy/oci/fitroute-backup.service deploy/oci/fitroute-backup.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now fitroute-backup.timer
   sudo systemctl start fitroute-backup.service     # 바로 한 번 실행해 본다
   journalctl -u fitroute-backup.service -n 20      # "업로드 완료: db/..." 줄 확인
   ```
   콘솔 버킷의 개체 목록에서 `db/...-daily.sql.gz`가 보이면 끝이다.

선택(안전망): 스크립트가 실패해도 버킷이 커지지 않게 버킷 상세 → Lifecycle policy rules → Create Rule로 "개체 생성 후 60일이 지나면 삭제"를 추가할 수 있다. 이때 루트 구획에 `Allow service objectstorage-<지역 식별자> to manage object-family in compartment <구획 이름>` 정책이 먼저 있어야 한다. 규칙은 하루 한 번 돌고 일 단위 날짜 기준이라 "최신 N개" 보관은 위 스크립트가 맡는다.

### 복원할 때

```bash
oci os object get --auth instance_principal --namespace-name <Namespace> --bucket-name fitroute-db-backup \
  --name db/<파일 이름>.sql.gz --file ./restore.sql.gz
```
받은 파일을 `gunzip -c restore.sql.gz | docker compose ... exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot jobslab'` 로 넣는다. 복원은 아직 실제로 해 보지 않았다.

### 참고(Oracle 공식 문서)
- Always Free 한도: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- 인스턴스 주체·동적 그룹·CLI `--auth instance_principal`: https://docs.oracle.com/en-us/iaas/Content/Identity/Tasks/callingservicesfrominstances.htm
- Object Storage 정책(`manage objects`, `target.bucket.name`): https://docs.oracle.com/en-us/iaas/Content/Identity/Reference/objectstoragepolicyreference.htm
- 수명 주기 규칙: https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/usinglifecyclepolicies.htm
- CLI 설치: https://docs.oracle.com/en-us/iaas/Content/API/SDKDocs/cliinstall.htm

## 한계

- 자동 롤백은 이미지만 되돌린다. 새 버전이 잠시 동안 DB에 쓴 데이터는 되돌리지 않는다. 백업은 교체 직전 상태다.
- 새 이미지를 올리는 순간 backend와 web 컨테이너가 다시 만들어져 수십 초 동안 접속이 끊긴다(무중단 배포 아님).
- 확인 주기가 3분이라 push 후 반영까지 빌드 시간에 더해 최대 약 3분 더 걸린다.
- VM 한 대라 VM 자체의 장애에는 대응하지 않는다(외부 보관을 켜면 데이터만은 남는다). 메모리가 1GB라 교체 중에는 스왑에 의존한다.
- 업데이트 중 서버가 재부팅되면 중간 상태에서 멈출 수 있다. 다음 타이머 실행이 다시 비교해 이어서 처리한다.
- 같은 실패 이미지는 다시 시도하지 않는다(실패 기록: `/var/lib/fitroute-update/failed-images`). 같은 이미지로 재시도하려면 이 파일을 지운다.
