#!/usr/bin/env bash
# DB 백업 파일 하나를 OCI Object Storage 버킷에 올리고, 오래된 것을 지운다(외부 보관).
#
# 사용: offsite-backup.sh <백업 파일 경로> <deploy|daily>
# 선택 기능(opt-in): deploy/.env 에 OCI_BACKUP_BUCKET 과 OCI_BACKUP_NAMESPACE 가 모두 있을 때만 동작한다.
#   없으면 아무것도 하지 않고 0으로 끝난다. 업로드가 실패해도 경고만 남기고 1을 돌려줄 뿐,
#   호출하는 쪽(update.sh, backup.sh)은 이 결과로 배포나 로컬 백업을 멈추지 않는다.
# 인증: 인스턴스 주체(instance principal). 키·설정 파일이 VM 디스크에 없다. 설정 방법은 deploy/oci/README.md.
# 환경변수/.env: OCI_BACKUP_BUCKET, OCI_BACKUP_NAMESPACE, OCI_BACKUP_KEEP(종류별 보관 개수, 기본 14)
set -uo pipefail

APP_DIR="${FITROUTE_DIR:-/home/ubuntu/fitroute}"
ENV_FILE="$APP_DIR/deploy/.env"
OCI_TIMEOUT=120   # oci 명령 하나당 최대 초. 멈춰도 배포가 오래 막히지 않게 한다.

log() { printf '%s offsite-backup: %s\n' "$(date '+%F %T')" "$*"; }

file="${1:-}"; kind="${2:-}"
case "$kind" in deploy|daily) ;; *) log "WARN 사용법: offsite-backup.sh <파일> <deploy|daily>"; exit 1 ;; esac

env_value() { [ -f "$ENV_FILE" ] && { grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- | tr -d '\r"' || true; }; }
BUCKET="${OCI_BACKUP_BUCKET:-$(env_value OCI_BACKUP_BUCKET)}"
NAMESPACE="${OCI_BACKUP_NAMESPACE:-$(env_value OCI_BACKUP_NAMESPACE)}"
KEEP="${OCI_BACKUP_KEEP:-$(env_value OCI_BACKUP_KEEP)}"; KEEP="${KEEP:-14}"

[ -n "$BUCKET" ] || exit 0   # 설정 안 함 = 기능 꺼짐
if [ -z "$NAMESPACE" ]; then log "WARN OCI_BACKUP_BUCKET 은 있는데 OCI_BACKUP_NAMESPACE 가 없어 건너뛴다."; exit 1; fi
case "$KEEP" in ''|*[!0-9]*|0) log "WARN OCI_BACKUP_KEEP 은 1 이상의 숫자여야 한다(받은 값: $KEEP). 14로 대신한다."; KEEP=14 ;; esac
[ -f "$file" ] || { log "WARN 백업 파일 없음: $file"; exit 1; }

OCI="${OCI_BIN:-$(command -v oci || true)}"
[ -n "$OCI" ] || OCI="$(ls /usr/local/bin/oci /home/ubuntu/bin/oci 2>/dev/null | head -n1 || true)"
if [ -z "$OCI" ]; then log "WARN oci CLI 를 찾을 수 없어 외부 보관을 건너뛴다(README의 CLI 설치 참고)."; exit 1; fi

oci_os() { timeout "$OCI_TIMEOUT" "$OCI" os "$@" --auth instance_principal --namespace-name "$NAMESPACE" --bucket-name "$BUCKET"; }

# 개체 이름: db/<YYYYMMDD-HHMMSS>-<종류>.sql.gz  (이름 순서 = 시간 순서)
ts="$(basename "$file" | sed -E 's/^[a-z]+-([0-9]{8}-[0-9]{6})\.sql\.gz$/\1/')"
case "$ts" in [0-9]*-[0-9]*) ;; *) log "WARN 파일 이름에서 시각을 읽지 못함: $file"; exit 1 ;; esac
name="db/$ts-$kind.sql.gz"

if ! out="$(oci_os object put --name "$name" --file "$file" --force 2>&1)"; then
  log "WARN 업로드 실패($name): $(printf '%s' "$out" | tail -n 3 | tr '\n' ' ')"
  exit 1
fi
log "업로드 완료: $name ($(du -h "$file" | cut -f1))"

# 같은 종류의 최신 KEEP개만 남기고 나머지를 지운다. 목록을 못 읽으면 아무것도 지우지 않는다.
if ! listing="$(oci_os object list --prefix db/ --all --query 'data[*].name' 2>&1)"; then
  log "WARN 목록 조회 실패로 오래된 백업 정리를 건너뛴다: $(printf '%s' "$listing" | tail -n 2 | tr '\n' ' ')"
  exit 1
fi
printf '%s\n' "$listing" | grep -oE "\"db/[0-9]{8}-[0-9]{6}-$kind\.sql\.gz\"" | tr -d '"' \
  | sort -r | tail -n +$((KEEP + 1)) | while IFS= read -r old; do
    if oci_os object delete --object-name "$old" --force >/dev/null 2>&1; then
      log "오래된 백업 삭제: $old"
    else
      log "WARN 삭제 실패: $old"
    fi
  done
exit 0
