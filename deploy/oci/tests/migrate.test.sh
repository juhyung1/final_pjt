#!/usr/bin/env bash
# migrate.sh 를 "진짜 MySQL 8.4 컨테이너"에 돌려 보는 로컬 테스트. docker 가 필요하다.
# 사용(저장소 루트에서): bash deploy/oci/tests/migrate.test.sh
# 옛 스키마(경험 제목·회고 링크 칸이 생기기 전)를 만들어 두고, 자동 적용이 그 두 칸을 더하는지 확인한다.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
MIGRATE="$ROOT/deploy/oci/migrate.sh"
NAME="fitroute-migrate-test-$$"
WORK="$(mktemp -d)"
fail=0
ok()   { echo "PASS  $1"; }
bad()  { echo "FAIL  $1"; fail=1; }
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT

# 옛 스키마: 경험 제목(5104f376)이 들어오기 직전 커밋의 schema.sql
OLD_SCHEMA_REF="${OLD_SCHEMA_REF:-$(git -C "$ROOT" log -1 --format=%H --diff-filter=A -- backend/migrations/2026-12-10-experience-title.sql)^}"
git -C "$ROOT" show "$OLD_SCHEMA_REF:schema.sql" > "$WORK/old-schema.sql" || { echo "옛 schema.sql 을 못 구했다"; exit 2; }

docker run -d --name "$NAME" -e MYSQL_ROOT_PASSWORD=test -e MYSQL_DATABASE=jobslab mysql:8.4 >/dev/null
for i in $(seq 1 60); do docker exec "$NAME" mysqladmin ping -uroot -ptest --silent >/dev/null 2>&1 && break; sleep 2; done
sleep 3
sql() { docker exec -i "$NAME" mysql -uroot -ptest jobslab -N -B 2>/dev/null; }
docker exec -i "$NAME" mysql -uroot -ptest jobslab < "$WORK/old-schema.sql" 2>/dev/null || { echo "옛 스키마 적재 실패"; exit 2; }
col() { echo "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='jobslab' AND table_name='$1' AND column_name='$2'" | sql; }

mkdir -p "$WORK/app/deploy"
export FITROUTE_DIR="$WORK/app" FITROUTE_MYSQL_CONTAINER="$NAME" FITROUTE_MIGRATIONS_DIR="$ROOT/backend/migrations"
run() { bash "$MIGRATE" fake-image 2>&1; }

echo "--- 시작 상태: title=$(col experience title) output_links=$(col retrospective output_links) (둘 다 0이어야 함)"

# 1) 기준선 없이 첫 실행 -> 실패해야 한다
out="$(run)"; rc=$?
[ $rc -ne 0 ] && echo "$out" | grep -q MIGRATION_BASELINE && ok "기준선 없으면 첫 실행을 거부한다" || bad "기준선 없는 첫 실행 거부 (rc=$rc)"

# 2) 틀린 기준선 -> 실패
echo "MIGRATION_BASELINE=2000-01-01-nothing" > "$WORK/app/deploy/.env"
out="$(run)"; rc=$?
[ $rc -ne 0 ] && ok "없는 파일을 기준선으로 쓰면 거부한다" || bad "틀린 기준선 거부"

# 3) 올바른 기준선 -> 그 뒤 두 파일만 적용
echo "MIGRATION_BASELINE=2026-12-07-skill-tag-suggestion" > "$WORK/app/deploy/.env"
out="$(run)"; rc=$?
[ $rc -eq 0 ] && [ "$(col experience title)" = 1 ] && [ "$(col retrospective output_links)" = 1 ] && ok "기준선 이후 마이그레이션 2개가 적용됐다" || { bad "기준선 이후 적용 (rc=$rc)"; echo "$out"; }
auto="$(echo "SELECT COUNT(*) FROM schema_migrations WHERE source='auto'" | sql)"; base="$(echo "SELECT COUNT(*) FROM schema_migrations WHERE source='baseline'" | sql)"
[ "$auto" = 2 ] && [ "$base" = 9 ] && ok "기록: baseline 9개 + auto 2개" || bad "기록 개수 baseline=$base auto=$auto"

# 4) 다시 실행 -> 아무것도 안 한다(멱등)
out="$(run)"; rc=$?
[ $rc -eq 0 ] && ! echo "$out" | grep -q "마이그레이션 적용" && ok "다시 실행해도 아무것도 적용하지 않는다" || { bad "재실행 멱등 (rc=$rc)"; echo "$out"; }

# 5) 새 파일 추가 -> 그것만 적용
cp -r "$ROOT/backend/migrations" "$WORK/mig"; export FITROUTE_MIGRATIONS_DIR="$WORK/mig"
echo "ALTER TABLE users ADD COLUMN mig_test_col INT NULL;" > "$WORK/mig/2099-01-01-add-col.sql"
out="$(run)"; rc=$?
[ $rc -eq 0 ] && [ "$(col users mig_test_col)" = 1 ] && echo "$out" | grep -q "2099-01-01-add-col" && ok "새 파일 하나만 적용된다" || { bad "새 파일 적용 (rc=$rc)"; echo "$out"; }

# 6) 실패하는 파일 -> 멈추고, 기록하지 않고, 뒤 파일도 실행하지 않는다
echo "ALTER TABLE no_such_table ADD COLUMN x INT;" > "$WORK/mig/2099-02-01-bad.sql"
echo "ALTER TABLE users ADD COLUMN after_bad_col INT NULL;" > "$WORK/mig/2099-03-01-after-bad.sql"
out="$(run)"; rc=$?
rec="$(echo "SELECT COUNT(*) FROM schema_migrations WHERE filename IN ('2099-02-01-bad.sql','2099-03-01-after-bad.sql')" | sql)"
[ $rc -ne 0 ] && [ "$rec" = 0 ] && [ "$(col users after_bad_col)" = 0 ] && ok "실패하면 멈추고 기록하지 않으며 뒤 파일을 실행하지 않는다" || { bad "실패 처리 (rc=$rc rec=$rec)"; echo "$out"; }

# 7) 적용된 파일을 고치면 경고만 하고 다시 실행하지 않는다
rm "$WORK/mig/2099-02-01-bad.sql" "$WORK/mig/2099-03-01-after-bad.sql"
echo "-- edited" >> "$WORK/mig/2099-01-01-add-col.sql"
out="$(run)"; rc=$?
[ $rc -eq 0 ] && echo "$out" | grep -q "내용이 바뀌었다" && ok "적용된 파일 수정은 경고만 한다" || { bad "수정 감지 (rc=$rc)"; echo "$out"; }

# 8) 이상한 파일 이름 거부
touch "$WORK/mig/2099-04-01-x;rm.sql"
out="$(run)"; rc=$?
[ $rc -ne 0 ] && ok "허용되지 않는 파일 이름을 거부한다" || bad "파일 이름 검사"


# ---- Codex 지적 반영 시나리오 -------------------------------------------------------------
reset_db() {  # $1 = schema.sql 을 꺼낼 git 커밋
  echo "DROP DATABASE jobslab; CREATE DATABASE jobslab" | docker exec -i "$NAME" mysql -uroot -ptest 2>/dev/null
  git -C "$ROOT" show "$1:schema.sql" | docker exec -i "$NAME" mysql -uroot -ptest jobslab 2>/dev/null
}
export FITROUTE_MIGRATIONS_DIR="$ROOT/backend/migrations"

# 9) depends-on: 이름 순서로는 ai-job-experiment-id 가 skill-tag-suggestion 보다 먼저지만, 선행 파일이 먼저 실행돼야 한다
#    (ai_job.experience_id 를 만드는 파일이 skill-tag-suggestion 이다). 옛 DB(12-04 시점)를 기준선 2026-12-06-notification 으로 올린다.
reset_db d2a78950
echo "MIGRATION_BASELINE=2026-12-06-notification" > "$WORK/app/deploy/.env"
out="$(run)"; rc=$?
st=$(echo "$out" | grep -n "마이그레이션 적용: 2026-12-07-skill-tag-suggestion" | cut -d: -f1); ai=$(echo "$out" | grep -n "마이그레이션 적용: 2026-12-07-ai-job-experiment-id" | cut -d: -f1)
[ $rc -eq 0 ] && [ -n "$st" ] && [ -n "$ai" ] && [ "$st" -lt "$ai" ] && [ "$(col ai_job experience_id)" = 1 ] && [ "$(col ai_job experiment_id)" = 1 ] \
  && ok "depends-on 으로 선행 파일(skill-tag-suggestion)이 먼저 실행된다" || { bad "의존성 순서 (rc=$rc st=$st ai=$ai)"; echo "$out"; }

# 10) 기준선 초기화가 중간에 끊긴 상태(표는 있고 기록 일부만, 완료 표지 없음)면 이어 가지 않고 멈춘다
reset_db d2a78950
echo "CREATE TABLE schema_migrations (filename VARCHAR(255) NOT NULL PRIMARY KEY, checksum CHAR(64) NOT NULL, source VARCHAR(20) NOT NULL, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP); INSERT INTO schema_migrations (filename, checksum, source) VALUES ('2026-12-02-scrap-snapshot.sql','x','baseline');" | sql
out="$(run)"; rc=$?
[ $rc -ne 0 ] && echo "$out" | grep -q "완료 표지" && [ "$(col ai_job experience_id)" = 0 ] && ok "불완전한 기준선 기록이 있으면 실행하지 않고 멈춘다" || { bad "불완전 기준선 거부 (rc=$rc)"; echo "$out"; }
# 표만 있고 기록이 비어 있으면(끊긴 직후) 다시 초기화하고 이어서 진행한다
echo "DELETE FROM schema_migrations" | sql
out="$(run)"; rc=$?
mk="$(echo "SELECT COUNT(*) FROM schema_migrations WHERE filename='__initialized__'" | sql)"
[ $rc -eq 0 ] && [ "$mk" = 1 ] && [ "$(col ai_job experience_id)" = 1 ] && ok "빈 표는 다시 초기화하고 완료 표지를 남긴다" || { bad "빈 표 재초기화 (rc=$rc mk=$mk)"; echo "$out"; }

# 11) 적용 기록을 읽지 못하면 이미 적용한 파일을 다시 실행하지 않고 즉시 중단한다(가짜 docker 로 조회만 실패시킨다)
mkdir -p "$WORK/shim"; REAL_DOCKER="$(command -v docker)"
cat > "$WORK/shim/docker" <<EOS
#!/bin/bash
in="\$(cat)"
if [[ "\$in" == *"SELECT filename, checksum"* ]]; then echo "simulated connection failure" >&2; exit 1; fi
printf '%s' "\$in" | "$REAL_DOCKER" "\$@"
EOS
chmod +x "$WORK/shim/docker"
out="$(PATH="$WORK/shim:$PATH" run)"; rc=$?
[ $rc -ne 0 ] && echo "$out" | grep -q "읽지 못했다" && ! echo "$out" | grep -q "마이그레이션 적용" && ok "적용 기록 조회 실패 시 아무것도 실행하지 않고 중단한다" || { bad "이력 조회 실패 처리 (rc=$rc)"; echo "$out"; }

[ $fail -eq 0 ] && echo "ALL PASS" || echo "FAILED"
exit $fail
