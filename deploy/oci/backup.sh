#!/usr/bin/env bash
# 하루 한 번 DB를 덤프한다(systemd 타이머 fitroute-backup.timer). 배포가 없는 날에도 백업이 쌓이게 한다.
# 로컬: BACKUP_DIR/daily-<시각>.sql.gz 최근 7개(배포 직전 백업 fitroute-*.sql.gz 와 따로 센다).
# 외부 보관: deploy/.env 에 OCI_BACKUP_BUCKET 이 있을 때만 offsite-backup.sh 가 올린다. 실패해도 로컬 백업은 유지된다.
# 출력은 journald 로 간다: journalctl -u fitroute-backup.service
set -euo pipefail

APP_DIR="${FITROUTE_DIR:-/home/ubuntu/fitroute}"
BACKUP_DIR="${FITROUTE_BACKUP_DIR:-/home/ubuntu/fitroute-backups}"
LOCK_FILE="${FITROUTE_LOCK_FILE:-/run/fitroute-update.lock}"
ENV_FILE="$APP_DIR/deploy/.env"
COMPOSE_FILE="$APP_DIR/compose.production.yml"
KEEP_DAILY=7

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }
[ -f "$COMPOSE_FILE" ] && [ -f "$ENV_FILE" ] || { log "ERROR compose 파일이나 .env 가 없다"; exit 1; }

# 배포(update.sh)가 컨테이너를 바꾸는 중이면 끝날 때까지 최대 10분 기다린다(같은 잠금 파일).
exec 9>"$LOCK_FILE"
flock -w 600 9 || { log "ERROR 배포가 10분 넘게 끝나지 않아 오늘 백업을 건너뛴다."; exit 1; }

compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }

mkdir -p "$BACKUP_DIR"
mysql_cid="$(compose ps -q mysql 2>/dev/null | head -n1 || true)"
if [ -z "$mysql_cid" ] || [ "$(docker inspect --format '{{.State.Running}}' "$mysql_cid")" != "true" ]; then
  log "ERROR MySQL 컨테이너가 실행 중이 아니라 백업할 수 없다."
  exit 1
fi

backup="$BACKUP_DIR/daily-$(date +%Y%m%d-%H%M%S).sql.gz"
if compose exec -T mysql sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --routines --triggers --default-character-set=utf8mb4 jobslab' \
    | gzip >"$backup.tmp"; then
  mv "$backup.tmp" "$backup"
  chmod 600 "$backup"
  log "일일 백업 완료: $backup ($(du -h "$backup" | cut -f1))"
else
  rm -f "$backup.tmp"
  log "ERROR 일일 백업 실패"
  exit 1
fi
ls -1t "$BACKUP_DIR"/daily-*.sql.gz 2>/dev/null | tail -n +$((KEEP_DAILY + 1)) | xargs -r rm -- || true

export FITROUTE_DIR="$APP_DIR"
timeout 600 bash "$(dirname "$0")/offsite-backup.sh" "$backup" daily || log "WARN 외부 보관은 이번에 하지 못했다. 로컬 백업은 남아 있다."
