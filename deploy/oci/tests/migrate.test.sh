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

[ $fail -eq 0 ] && echo "ALL PASS" || echo "FAILED"
exit $fail
