# 백엔드 기동 실패: .env를 셸 source로 읽으면 DB_URL이 비어 있음

## 1. 한 줄 요약

공식 측정 전 로컬 배포에서 `.env`를 `. ./.env`로 읽어 백엔드를 띄웠더니 `DB_URL`이 비어 `Failed to determine suitable jdbc url`로 시작하지 못했다. 한 줄씩 첫 `=` 기준으로 잘라 환경 변수로 넣어 해결했다.

- 관련: WBS WT-03 · 요구사항 NF1303 · 브랜치 `test/WT-03-nf1303-official`

## 2. 증상

- `backend`에서 `./gradlew bootRun`을 부르기 전에 `set -a; . ../.env; set +a`로 환경 변수를 만들고, `DB_URL`만 포트를 3307로 바꿔 넘겼다.
- `:bootRun FAILED`, 로그: `Failed to configure a DataSource: 'url' attribute is not specified ... Failed to determine suitable jdbc url`.
- 셸에서 `echo ${#DB_URL}`(길이만 출력)이 0이었다.

## 3. 조사 근거

- `application.yml`은 `url: ${DB_URL}`이고 `.env`를 `optional:file:../.env[.properties]`로도 읽는다. OS 환경 변수가 우선이라, 환경 변수가 비면 `.env`의 값이 쓰이지 못하고 위 오류가 났다.
- `.env`를 값 출력 없이 한 줄씩 분해해 보니 `DB_URL` 한 줄 길이는 85자였고 `?` 뒤 매개변수가 `&`로 두 개 이어져 있었다.

## 4. 원인

- 직접 원인: 셸의 `source`는 `.env`를 셸 문법으로 해석한다. 따옴표 없는 `KEY=값?a=b&c=d`에서 `&`가 "앞 명령을 백그라운드로 실행"하는 구분자로 읽혀 `DB_URL` 대입이 서브셸에 갇히고 현재 셸의 `DB_URL`은 비었다.
- 근본 원인: `.env`는 셸 스크립트가 아니라 `KEY=VALUE` 속성 파일 형식인데 셸 문법으로 읽었다. 같은 파일을 Spring과 docker compose는 속성 파일로 읽으므로 거기서는 문제가 없었다.

## 5. 시도와 결과

- 처음 방식(버림): `set -a; . ../.env`. 위 이유로 실패.
- 바꾼 방식: `while IFS= read -r line` 로 줄을 읽어 `#` 주석과 빈 줄은 건너뛰고, 첫 `=` 앞을 키, 뒤를 값으로 잘라 `export "$k=$v"`. 이후 `DB_URL`만 `sed`로 `:3306`을 `:3307`로 바꿨다. 값은 어디에도 출력하지 않았다.

## 6. 해결과 검증

```bash
while IFS= read -r line || [ -n "$line" ]; do
  line=${line%$'\r'}; case "$line" in \#*|'') continue;; esac
  k=${line%%=*}; v=${line#*=}; export "$k=$v"
done < ../.env
```

- 검증: 같은 방식으로 띄운 백엔드가 `Started JobslabApplication`, `GET /api/health`가 `{"status":"UP"}`. 이후 NF1303 측정이 3307 docker DB에서 끝까지 돌았다.

## 7. 개념 메모와 재발 방지

- `.env`는 셸이 아니라 속성 파일 형식이다. 값에 `&`·`;`·공백이 들어갈 수 있으니 셸 `source`로 읽지 않는다. 읽어야 하면 첫 `=`로 잘라 넣거나 값을 따옴표로 감싼다.
- 환경 변수와 `.env` 파일이 둘 다 있으면 Spring은 환경 변수를 먼저 쓴다. 그래서 "비어 있는 환경 변수"가 `.env`의 올바른 값을 가리는 일이 생긴다.
- 런북(로컬 배포)에 "`.env`를 셸로 source하지 말 것"을 한 줄 더하면 같은 실수를 막을 수 있다(확인 필요: 런북은 저장소 밖 파일).
