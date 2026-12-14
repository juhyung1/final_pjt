# 운영 compose가 AI 설정을 backend에 전달 (QA2, 2026-12-14)

- 한 줄 요약: `compose.production.yml`의 backend가 `AI_API_KEY`만 받던 것을, AI 모델·한도 등 나머지 `AI_*` 7개도 `deploy/.env`로 바꿀 수 있게 받는다. `.env`에 없으면 `application.yml`과 같은 기본값을 쓰므로 지금 운영 동작은 그대로다.
- 기록 주체: 이인지, AI 작성 · 브랜치: `docs/QA2-ops-env-and-presentation`
- 출발점: [WD-02 개발 마감 정리](2026-12-14-WD-02-개발-마감-정리.md)에서 "실서버 compose가 AI 설정 일부를 넘기지 않는 점은 확인 필요"로 남긴 것.

## 개념
- Spring Boot는 `application.yml`의 `${AI_MODEL:gpt-4o-mini}`를 "환경변수 `AI_MODEL`이 있으면 그 값, 없으면 `gpt-4o-mini`"로 읽는다. 컨테이너에 환경변수를 안 넘기면 yml 기본값이 쓰이므로 지금까지는 기본값으로 동작했다. 다만 운영자가 `deploy/.env`에 `AI_DAILY_LIMIT=50`을 써도 compose가 backend로 전달하지 않아 값이 무시됐다.
- 함정: compose에서 `AI_MODEL: ${AI_MODEL:-}`처럼 쓰면 `.env`에 값이 없을 때 **빈 문자열**이 컨테이너에 들어간다. 환경변수가 "있지만 비어 있음"이 되어 Spring이 yml 기본값 대신 빈 값을 읽는다(모델 이름이 빈 문자열, 한도 숫자 변환 실패 등). 그래서 `${VAR:-<기본값>}`으로 기본값을 compose에 직접 적었다. compose의 `:-`는 변수가 없을 때뿐 아니라 **비어 있을 때도** 기본값을 쓴다(`AI_MODEL=`만 적어 둔 경우도 안전).

## 바뀐 것
[compose.production.yml](../../../compose.production.yml) backend `environment`에 7개를 더했다. 기본값은 [application.yml](../../../backend/src/main/resources/application.yml) `app.ai.*`(43~57줄)와 한 줄씩 대조했다.

| 환경변수 | compose 기본값 | application.yml 기본값 | 일치 |
|---|---|---|---|
| `AI_BASE_URL` | `https://gms.ssafy.io/gmsapi/api.openai.com/v1` | 같음 | O |
| `AI_MODEL` | `gpt-4o-mini` | 같음 | O |
| `AI_EXTRACT_MODEL` | `gpt-4o` | 같음 | O |
| `AI_EXTRACT_TEMPERATURE` | `0` | 같음 | O |
| `AI_DAILY_LIMIT` | `20` | 같음 | O |
| `AI_ALLOW_EVAL_EXTRACT` | `false` | 같음 | O |
| `AI_RECOVER_ON_STARTUP` | `true` | 같음 | O |

- `UPLOAD_DIR`: 이미 `/app/uploads`로 고정해 넘기고 있고 `uploads` 볼륨 마운트 위치와 같다. 바꾸면 업로드가 볼륨 밖에 쌓여 재배포 때 사라지므로 `.env`로 열지 않았다.
- `AI_API_KEY`는 기존대로 비밀 값이라 기본값 없이 `${AI_API_KEY:-}`다.
- [deploy/.env.example](../../../deploy/.env.example)에 위 값들을 **주석 처리한 예시**와 설명을 더했다. 주석이라 `.env.example`을 복사해 쓰는 사람도 값을 비워서 yml 기본값을 덮어쓰는 일이 없다.
- 영향 없음: 현재 운영 `deploy/.env`에는 `AI_*` 중 `AI_API_KEY`만 있다(요청 전달 내용 기준, 서버에서 직접 확인하지 않았다). 나머지 7개는 기본값이 들어가며, 이 값은 지금까지 yml에서 쓰던 값과 같다.
- 반영 방법: 새 이미지 배포 때 `update.sh`가 `compose up -d`로 backend를 다시 만들면 적용된다. 값을 바꾸려면 `.env` 수정 뒤 backend를 다시 만들어야 한다(`restart`는 환경변수를 다시 읽지 않는다).

## 검증
- `docker compose --env-file <임시 .env> -f compose.production.yml config`(Docker 29.10.1): `.env`에 `AI_API_KEY`만 있을 때 위 7개가 표의 기본값으로 풀리고 `UPLOAD_DIR=/app/uploads`는 그대로. `AI_MODEL=`(빈 값)과 `AI_DAILY_LIMIT=50`을 주면 각각 `gpt-4o-mini`, `50`으로 풀림(빈 값은 기본값으로 대체, 지정값은 반영). 임시 `.env`는 시험 뒤 지웠고 실제 키는 쓰지 않았다.
- 서버에서는 아무것도 실행하지 않았다. 실제 컨테이너에서 Spring이 읽은 값을 보는 확인은 다음 배포 뒤 몫이다(확인 필요). 방법 제안(허용 목록만 출력, 키·비밀번호 줄은 패턴에 걸리지 않음):
  ```bash
  docker compose --env-file deploy/.env -f compose.production.yml exec -T backend env \
    | grep -E '^AI_(BASE_URL|MODEL|EXTRACT_MODEL|EXTRACT_TEMPERATURE|DAILY_LIMIT|ALLOW_EVAL_EXTRACT|RECOVER_ON_STARTUP)='
  ```
- 비밀값(키·비밀번호)이 화면·로그에 찍히지 않게 허용 목록으로만 확인한다. `env | grep '^AI_'`, `docker compose config` 전체, `.env` 내용 출력은 `AI_API_KEY` 등을 평문으로 보여 주므로 쓰지 않는다. 설정 렌더링 확인은 `docker compose --env-file deploy/.env -f compose.production.yml config | grep -E '^\s+AI_(BASE_URL|MODEL|EXTRACT_MODEL|EXTRACT_TEMPERATURE|DAILY_LIMIT|ALLOW_EVAL_EXTRACT|RECOVER_ON_STARTUP):'`. 더미 키(`dummy-secret`)로 시험해 출력에 나오지 않는 것을 확인했다. `.env`에 어떤 항목이 있는지만 볼 때는 `grep -oE '^[A-Z_]+=' deploy/.env`(이름만)를 쓴다.

## 확인 필요 · 한계
- yml 기본값을 바꾸면 compose 기본값도 같이 바꿔야 한다(두 곳 관리). 같은 파일 주석에 적었다. 자동 검사는 없다.
- `AI_ALLOW_EVAL_EXTRACT`는 최종 평가(12/17~19) 전에 `false`여야 한다. 지금 기본값이 `false`라 안전하지만, `.env`에 `true`를 쓰면 평가용 공고 추출 결과가 운영자 화면에 보이니 쓰지 않는다.

## 관련 기록
- [운영 설정 확인 명령 비밀값 노출 (Codex P2)](../troubleshooting/2026-12-14-운영-설정-확인-명령-비밀값-노출.md)
