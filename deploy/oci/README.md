# Oracle VM 자동 업데이터

`release/deploy` 브랜치가 갱신되면 GitHub Actions(`.github/workflows/deploy.yml`)가 검증과 이미지 빌드를 마치고 GHCR(`ghcr.io`)에 이미지를 올린다. 이 폴더의 스크립트는 VM이 3분마다 GHCR를 확인해서 새 이미지를 가져와 교체하는 부분이다. Actions는 서버에 접속하지 않는다.

설계 이유와 대안 비교는 [결정 기록](../../docs/inji0212/decisions/2026-12-10-release-deploy-자동-배포-설계.md), 구현 설명은 [변경 기록](../../docs/inji0212/changes/2026-12-10-release-deploy-자동-배포-구현.md)에 있다.

| 파일 | 역할 |
|---|---|
| `update.sh` | pull → 비교 → 백업 → 교체 → 헬스체크 → 실패 시 롤백 |
| `fitroute-update.service` | `update.sh`를 한 번 실행하는 systemd 서비스(oneshot) |
| `fitroute-update.timer` | 부팅 2분 뒤 시작, 이후 3분마다 위 서비스를 실행 |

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
   chmod +x deploy/oci/update.sh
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
ls -lh ~/fitroute-backups/                       # DB 백업(최근 7개)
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

## 한계

- 자동 롤백은 이미지만 되돌린다. 새 버전이 잠시 동안 DB에 쓴 데이터는 되돌리지 않는다. 백업은 교체 직전 상태다.
- 새 이미지를 올리는 순간 backend와 web 컨테이너가 다시 만들어져 수십 초 동안 접속이 끊긴다(무중단 배포 아님).
- 확인 주기가 3분이라 push 후 반영까지 빌드 시간에 더해 최대 약 3분 더 걸린다.
- VM 한 대라 VM 자체의 장애에는 대응하지 않는다. 메모리가 1GB라 교체 중에는 스왑에 의존한다.
- 업데이트 중 서버가 재부팅되면 중간 상태에서 멈출 수 있다. 다음 타이머 실행이 다시 비교해 이어서 처리한다.
- 같은 실패 이미지는 다시 시도하지 않는다(실패 기록: `/var/lib/fitroute-update/failed-images`). 같은 이미지로 재시도하려면 이 파일을 지운다.
