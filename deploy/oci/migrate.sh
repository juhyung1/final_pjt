#!/usr/bin/env bash
# DB 마이그레이션 자동 적용기. update.sh 가 "DB 백업 직후, 앱 교체 직전"에 호출한다.
#
# 규칙(팀이 이미 쓰던 방식 그대로): backend/migrations/YYYY-MM-DD-이름.sql 파일을 이름 순서로 "딱 한 번"씩 실행한다.
# 어떤 파일을 이미 실행했는지는 DB의 schema_migrations 표에 적어 둔다. 파일은 백엔드 이미지의 /app/migrations 에
# 들어 있어서 앱 버전과 항상 같이 움직인다(서버에 저장소를 따로 받아 둘 필요가 없다).
#
# 사용: migrate.sh <백엔드 이미지 참조>
# 첫 실행(schema_migrations 가 아직 없을 때): 이미 반영돼 있는 마지막 파일 이름을 deploy/.env 의
#   MIGRATION_BASELINE= 에 적어 두어야 한다. 그 파일까지는 "이미 적용됨"으로만 기록하고 실행하지 않는다.
#   (빈 DB 는 루트 schema.sql 로 만들어져 그 시점까지의 마이그레이션이 이미 들어 있다.)
#
# 한계: MySQL 의 DDL(ALTER·CREATE)은 트랜잭션으로 되돌릴 수 없다. 파일 하나가 중간에 실패하면 일부만 적용된 채 멈춘다.
#   그때는 배포를 중단하고(앱은 교체하지 않음) 배포 전 백업으로 사람이 복구한다. deploy/oci/README.md 참고.
set -euo pipefail
export LC_ALL=C

IMAGE="${1:?사용법: migrate.sh <백엔드 이미지 참조>}"
APP_DIR="${FITROUTE_DIR:-/home/ubuntu/fitroute}"
ENV_FILE="$APP_DIR/deploy/.env"
COMPOSE_FILE="$APP_DIR/compose.production.yml"
# 아래 둘은 테스트용 훅이다. 운영에서는 비워 둔다.
MYSQL_CONTAINER="${FITROUTE_MYSQL_CONTAINER:-}"   # 지정하면 compose 대신 이 컨테이너에서 mysql 을 실행
MIG_DIR_OVERRIDE="${FITROUTE_MIGRATIONS_DIR:-}"   # 지정하면 이미지에서 꺼내지 않고 이 폴더를 쓴다

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }

# mysql 클라이언트를 컨테이너 안에서 실행한다. SQL 은 stdin 으로 받는다.
# 비밀번호는 컨테이너 환경변수로 컨테이너 안에서만 채워져 호스트의 명령줄·로그에 나오지 않는다.
db() {
  local cmd='MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot --default-character-set=utf8mb4 jobslab "$@"'
  if [ -n "$MYSQL_CONTAINER" ]; then
    docker exec -i "$MYSQL_CONTAINER" sh -c "$cmd" _ "$@"
  else
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T mysql sh -c "$cmd" _ "$@"
  fi
}
query() { db -N -B <<<"$1"; }

env_value() { [ -f "$ENV_FILE" ] && { grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true; } || true; }

# 1) 이 이미지가 가진 마이그레이션 파일을 구한다.
tmp=""
cleanup() { [ -z "$tmp" ] || rm -rf "$tmp"; }
trap cleanup EXIT
if [ -n "$MIG_DIR_OVERRIDE" ]; then
  dir="$MIG_DIR_OVERRIDE"
else
  tmp="$(mktemp -d)"
  cid="$(docker create "$IMAGE")"
  if ! docker cp "$cid:/app/migrations" "$tmp/" >/dev/null 2>&1; then
    docker rm "$cid" >/dev/null
    log "마이그레이션 폴더가 없는 이미지라 건너뛴다: $IMAGE"
    exit 0
  fi
  docker rm "$cid" >/dev/null
  dir="$tmp/migrations"
fi

mapfile -t files < <(cd "$dir" && ls -1 -- *.sql 2>/dev/null | sort)
if [ "${#files[@]}" -eq 0 ]; then log "적용할 마이그레이션 파일이 없다."; exit 0; fi
for f in "${files[@]}"; do
  # 파일 이름을 SQL 에 그대로 넣으므로 안전한 문자만 허용한다.
  [[ "$f" =~ ^[0-9A-Za-z._-]+\.sql$ ]] || { log "ERROR 허용되지 않는 마이그레이션 파일 이름: $f"; exit 1; }
done
checksum() { sha256sum "$dir/$1" | cut -d' ' -f1; }

# 2) schema_migrations 표가 없으면 만들고 기준선(baseline)까지를 적용된 것으로 기록한다.
exists="$(query "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='schema_migrations'")"
if [ "$exists" = "0" ]; then
  baseline="$(env_value MIGRATION_BASELINE)"; baseline="${baseline%.sql}"
  if [ -z "$baseline" ]; then
    log "ERROR schema_migrations 가 없는 DB 의 첫 실행이다. deploy/.env 에 MIGRATION_BASELINE=<이미 반영된 마지막 파일 이름> 을 적어야 한다."
    exit 1
  fi
  found=0; for f in "${files[@]}"; do [ "${f%.sql}" = "$baseline" ] && found=1; done
  if [ "$found" -ne 1 ]; then log "ERROR MIGRATION_BASELINE=$baseline 에 해당하는 파일이 이 이미지에 없다."; exit 1; fi
  query "CREATE TABLE schema_migrations (filename VARCHAR(255) NOT NULL PRIMARY KEY, checksum CHAR(64) NOT NULL, source VARCHAR(20) NOT NULL, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) DEFAULT CHARSET=utf8mb4" >/dev/null
  for f in "${files[@]}"; do
    [[ "$f" > "$baseline.sql" ]] && continue
    query "INSERT INTO schema_migrations (filename, checksum, source) VALUES ('$f', '$(checksum "$f")', 'baseline')" >/dev/null
  done
  log "schema_migrations 를 만들고 기준선 $baseline 까지를 적용된 것으로 기록했다."
fi

# 3) 아직 적용하지 않은 파일을 이름 순서로 실행한다. 하나라도 실패하면 거기서 멈춘다.
declare -A applied
while IFS=$'\t' read -r name sum; do [ -n "$name" ] && applied[$name]="$sum"; done < <(query "SELECT filename, checksum FROM schema_migrations")

count=0
for f in "${files[@]}"; do
  sum="$(checksum "$f")"
  if [ -n "${applied[$f]+x}" ]; then
    [ "${applied[$f]}" = "$sum" ] || log "WARN 이미 적용한 $f 의 내용이 바뀌었다. 다시 실행하지 않는다(적용된 파일은 고치지 말고 새 파일을 추가한다)."
    continue
  fi
  log "마이그레이션 적용: $f"
  if ! db <"$dir/$f"; then
    log "ERROR $f 적용 실패. 일부만 적용됐을 수 있다. 배포를 중단한다. 복구는 배포 전 백업으로 사람이 한다."
    exit 1
  fi
  query "INSERT INTO schema_migrations (filename, checksum, source) VALUES ('$f', '$sum', 'auto')" >/dev/null
  count=$((count + 1))
done
[ "$count" -eq 0 ] || log "마이그레이션 ${count}개 적용 완료."
exit 0
