#!/usr/bin/env bash
# Fitroute 이미지 업데이터 (Oracle VM에서 systemd 타이머가 3분마다 실행한다).
#
# 하는 일: GHCR의 :release 이미지를 가져와 지금 실행 중인 이미지와 비교하고,
#         다르면 DB 백업 -> 교체 -> 헬스체크 -> 실패 시 이전 이미지로 되돌리기까지 한다.
# DB 스키마 변경: backend/migrations/*.sql 을 migrate.sh 가 앱 교체 전에 한 번씩 자동 적용한다(아래 3-1).
#   앱을 되돌려도 스키마는 되돌리지 않으므로 마이그레이션은 "칸·표 추가" 위주(앱이 옛 버전이어도 동작)로 쓴다.
# 하지 않는 일: 시드 데이터(data/seed) 갱신. 필요하면 데이터 변경을 마이그레이션 파일로 만든다.
#   자세한 규칙: backend/migrations/README.md, deploy/oci/README.md
#
# 환경변수(모두 선택): FITROUTE_DIR, FITROUTE_BACKUP_DIR, FITROUTE_STATE_DIR, FITROUTE_LOG_FILE
set -euo pipefail

APP_DIR="${FITROUTE_DIR:-/home/ubuntu/fitroute}"
BACKUP_DIR="${FITROUTE_BACKUP_DIR:-/home/ubuntu/fitroute-backups}"
STATE_DIR="${FITROUTE_STATE_DIR:-/var/lib/fitroute-update}"
LOG_FILE="${FITROUTE_LOG_FILE:-/var/log/fitroute-update.log}"
LOCK_FILE="${FITROUTE_LOCK_FILE:-/run/fitroute-update.lock}"
ENV_FILE="$APP_DIR/deploy/.env"
COMPOSE_FILE="$APP_DIR/compose.production.yml"
FAILED_FILE="$STATE_DIR/failed-images"   # 롤백한 실패 이미지 ID 쌍(backend web)
KEEP_BACKUPS=7
HEALTH_TIMEOUT=120
SERVICES=(backend web)

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }

# 1) 동시 실행 방지. 이미 돌고 있으면 조용히 끝낸다(타이머가 다시 부른다).
mkdir -p "$STATE_DIR"
exec 9>"$LOCK_FILE"
flock -n 9 || exit 0

# 이후 출력은 로그 파일로 보낸다. 변경이 없으면 아무것도 출력하지 않아 로그가 커지지 않는다.
exec >>"$LOG_FILE" 2>&1

[ -f "$COMPOSE_FILE" ] || { log "ERROR $COMPOSE_FILE 없음"; exit 1; }
[ -f "$ENV_FILE" ] || { log "ERROR $ENV_FILE 없음"; exit 1; }

# .env 전체를 source 하지 않고 필요한 키 두 개만 읽는다(값에 & 등이 있으면 셸이 깨진다).
env_value() { grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true; }
OWNER="$(env_value GHCR_OWNER)"; OWNER="${OWNER:-juhyung1}"
TAG="$(env_value APP_TAG)"; TAG="${TAG:-release}"
image_ref() { printf 'ghcr.io/%s/final_pjt-%s' "$OWNER" "$1"; }

compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }

# 지금 실행 중인 서비스의 이미지 ID(없으면 빈 문자열).
running_image_id() {
  local cid
  cid="$(compose ps -q "$1" 2>/dev/null | head -n1 || true)"
  [ -n "$cid" ] && docker inspect --format '{{.Image}}' "$cid" 2>/dev/null || true
}
# 태그가 가리키는 이미지 ID.
tag_image_id() { docker image inspect --format '{{.Id}}' "$1" 2>/dev/null || true; }

# 2) 새 이미지를 가져온다. 변경이 없으면 매니페스트만 확인하므로 가볍다.
#    실패(네트워크·인증)는 로그를 남기고 종료 코드 1로 끝난다. 타이머는 계속 돈다.
for s in "${SERVICES[@]}"; do
  if ! out="$(docker pull --quiet "$(image_ref "$s"):$TAG" 2>&1)"; then
    log "ERROR $s 이미지 pull 실패: $out"
    exit 1
  fi
done

declare -A NEW OLD
for s in "${SERVICES[@]}"; do
  NEW[$s]="$(tag_image_id "$(image_ref "$s"):$TAG")"
  OLD[$s]="$(running_image_id "$s")"
done


# pull이 로컬 :release 태그를 새 이미지로 옮겼다. 실제로 교체하지 않기로 했을 때 실행 중인 이미지로 되돌려
# 수동 compose up 이 엉뚱한 이미지를 올리지 않게 한다.
restore_local_tags() {
  local s
  for s in "${SERVICES[@]}"; do
    [ -z "${OLD[$s]}" ] || docker tag "${OLD[$s]}" "$(image_ref "$s"):$TAG"
  done
}

# 같으면 조용히 종료.
changed=0
for s in "${SERVICES[@]}"; do [ "${NEW[$s]}" = "${OLD[$s]}" ] || changed=1; done
[ "$changed" -eq 1 ] || exit 0

# 두 이미지가 같은 커밋(revision 라벨)에서 나왔을 때만 교체한다. release 태그를 옮기는 순간의 섞인 상태,
# 라벨이 없는 이미지는 이번 회차를 건너뛰고 다음 회차에 다시 본다.
revision_of() { docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$1" 2>/dev/null || true; }
rev_backend="$(revision_of "$(image_ref backend):$TAG")"
rev_web="$(revision_of "$(image_ref web):$TAG")"
if [ -z "$rev_backend" ] || [ "$rev_backend" != "$rev_web" ]; then
  log "WARN backend(${rev_backend:0:7})와 web(${rev_web:0:7})의 커밋이 달라 이번 회차는 건너뛴다."
  restore_local_tags
  exit 0
fi

# 이미 실패해 롤백한 이미지면 다시 시도하지 않는다. 새 이미지가 오면 이 조건이 깨져 재시도한다.
pair="${NEW[backend]} ${NEW[web]}"
if [ -f "$FAILED_FILE" ] && [ "$(cat "$FAILED_FILE")" = "$pair" ]; then
  # pull이 로컬 태그를 실패한 이미지로 옮겼으므로, 수동 compose up 때 잘못 올라가지 않게
  # 로컬 태그를 실행 중인 이미지로 되돌려 둔다.
  restore_local_tags
  exit 0
fi

log "새 이미지 감지: backend ${NEW[backend]:7:12}, web ${NEW[web]:7:12} (실행 중: backend ${OLD[backend]:7:12}, web ${OLD[web]:7:12})"

# 3) DB 백업. MYSQL_PWD는 "컨테이너 안에서" 컨테이너 환경변수로 채워지므로
#    비밀번호가 호스트의 명령줄(ps)이나 이 로그에 나오지 않는다.
#    MySQL이 꺼져 있으면 덤프할 수 없으므로 경고만 남기고 진행한다.
mkdir -p "$BACKUP_DIR"
mysql_cid="$(compose ps -q mysql 2>/dev/null | head -n1 || true)"
if [ -n "$mysql_cid" ] && [ "$(docker inspect --format '{{.State.Running}}' "$mysql_cid")" = "true" ]; then
  backup="$BACKUP_DIR/fitroute-$(date +%Y%m%d-%H%M%S).sql.gz"
  if compose exec -T mysql sh -c \
      'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --routines --triggers --default-character-set=utf8mb4 jobslab' \
      | gzip >"$backup.tmp"; then
    mv "$backup.tmp" "$backup"
    chmod 600 "$backup"
    log "백업 완료: $backup ($(du -h "$backup" | cut -f1))"
    # 외부 보관(선택): .env 에 OCI_BACKUP_BUCKET 이 있을 때만 동작한다. 실패해도 배포는 계속한다.
    FITROUTE_DIR="$APP_DIR" timeout 300 bash "$(dirname "$0")/offsite-backup.sh" "$backup" deploy \
      || log "WARN 외부 보관은 이번에 하지 못했다. 로컬 백업은 남아 있다."
  else
    rm -f "$backup.tmp"
    log "ERROR DB 백업 실패. 배포를 중단한다(이미지는 교체하지 않음)."
    # 로컬 태그가 새 이미지로 옮겨졌으므로 실행 중인 이미지로 되돌려 둔다.
    restore_local_tags
    exit 1
  fi
  # 최근 KEEP_BACKUPS개만 남긴다.
  ls -1t "$BACKUP_DIR"/fitroute-*.sql.gz 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -- || true
else
  log "WARN MySQL 컨테이너가 실행 중이 아니라 백업을 건너뛴다."
fi

# 3-1) DB 마이그레이션. 새 앱이 요구하는 칸·표를 앱 교체 전에 만든다. 실패하면 앱은 교체하지 않는다.
#      실패한 이미지 쌍은 기록해 같은 이미지를 3분마다 다시 시도하지 않는다(새 이미지가 오면 재시도).
export FITROUTE_DIR="$APP_DIR"
if ! bash "$(dirname "$0")/migrate.sh" "$(image_ref backend):$TAG"; then
  log "ERROR DB 마이그레이션 실패로 이번 배포를 중단한다. 현재 앱은 그대로 둔다. 백업: ${backup:-없음}"
  echo "$pair" >"$FAILED_FILE"
  restore_local_tags
  exit 1
fi

# 4) 지금 실행 중인 이미지를 :previous 로 남긴다(롤백용). 서비스마다 한 세대만 보관한다.
for s in "${SERVICES[@]}"; do
  [ -z "${OLD[$s]}" ] || docker tag "${OLD[$s]}" "$(image_ref "$s"):previous"
done

# 컨테이너 안에서 헬스체크가 통과하고 web이 떠 있는지 HEALTH_TIMEOUT초까지 기다린다.
# 외부 https가 아니라 내부 경로를 보므로 인증서·방화벽과 무관하게 앱 상태만 판단한다.
wait_healthy() {
  local timeout="$1" waited=0 bcid wcid status running
  while [ "$waited" -lt "$timeout" ]; do
    bcid="$(compose ps -q backend 2>/dev/null | head -n1 || true)"
    wcid="$(compose ps -q web 2>/dev/null | head -n1 || true)"
    if [ -n "$bcid" ] && [ -n "$wcid" ]; then
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$bcid" 2>/dev/null || true)"
      running="$(docker inspect --format '{{.State.Running}} {{.State.Restarting}}' "$wcid" 2>/dev/null || true)"
      if [ "$status" = "healthy" ] && [ "$running" = "true false" ] && \
         compose exec -T backend curl --fail --silent http://127.0.0.1:8080/api/health >/dev/null 2>&1; then
        return 0
      fi
    fi
    sleep 5
    waited=$((waited + 5))
  done
  return 1
}

# 5) 교체. 이미지는 이미 받았으므로 빌드·pull 없이 컨테이너만 다시 만든다. mysql은 설정이 같으면 그대로 둔다.
log "교체 시작"
# up 이 실패해도(web이 backend healthy를 기다리다 포기하는 경우 등) set -e 로 여기서 끝나지 않게 하고
# 헬스체크 실패와 같은 롤백 경로로 보낸다.
up_ok=0
compose up -d --no-build --pull never && up_ok=1

# 6) 헬스체크
if [ "$up_ok" -eq 1 ] && wait_healthy "$HEALTH_TIMEOUT"; then
  rm -f "$FAILED_FILE"
  # 8) 이전에 :release 였던 이미지는 이제 :previous 만 가진다. 그 전 세대(태그 없는 dangling)만 지운다.
  docker image prune -f >/dev/null
  log "교체 성공: backend ${NEW[backend]:7:12}, web ${NEW[web]:7:12}"
  exit 0
fi

# 7) 실패: :previous 를 :release 로 되돌려 다시 띄운다. 첫 배포라 이전 이미지가 없으면 되돌릴 수 없다.
log "ERROR 교체 실패(compose up 실패 또는 헬스체크 ${HEALTH_TIMEOUT}초 초과). 이전 이미지로 되돌린다."
echo "$pair" >"$FAILED_FILE"
rolled=0
for s in "${SERVICES[@]}"; do
  if [ -n "${OLD[$s]}" ]; then
    docker tag "${OLD[$s]}" "$(image_ref "$s"):$TAG"
    rolled=1
  fi
done
if [ "$rolled" -eq 0 ]; then
  log "ERROR 이전 이미지가 없어 되돌릴 수 없다(첫 배포). 수동 확인 필요."
  exit 1
fi
rollback_up_ok=0
compose up -d --no-build --pull never && rollback_up_ok=1
if [ "$rollback_up_ok" -eq 1 ] && wait_healthy 90; then
  log "롤백 성공. 실패한 이미지는 같은 이미지가 다시 오면 시도하지 않는다. 새 이미지가 오면 재시도한다."
else
  log "ERROR 롤백 후에도 헬스체크 실패. 수동 확인 필요: docker compose logs backend"
fi
exit 1
