# backend

직무실험실의 백엔드다. REST API를 `/api` 아래에 제공한다.

## 기술 스택

| 항목 | 버전 |
|---|---|
| 빌드 도구 | Gradle 9.9.2 (Groovy DSL, wrapper 포함) |
| 언어 | Java 25 |
| 프레임워크 | Spring Boot 4.2.0 (Spring Security 7) |
| DB | MySQL 8.4 |
| 영속성 | MyBatis (`mybatis-spring-boot-starter` 4.1.0) |
| API 문서 | springdoc-openapi 3.2.1 |
| 검증 | Bean Validation (`spring-boot-starter-validation`) |

- Spring Initializr(start.spring.io)는 MyBatis를 Boot 4.0.x까지만 지원한다. 그래서 `build.gradle`에 MyBatis 스타터를 직접 넣었다. Boot 4.2.0에서 컨텍스트가 뜨는 것까지 확인했다.
- springdoc 3.2.x는 Spring Boot 4.2.x용 버전이다.
- Lombok은 쓰지 않는다. (팀 결정, 11/30) DTO는 Java `record`로 쓰고, MyBatis는 생성자로 record에 매핑한다.

## 실행 방법

### 1. 환경 변수

저장소 루트의 `.env.example`을 복사해 `.env`를 만든다. `jobslab/.env`와 `jobslab/backend/.env` 둘 다 읽는다. 둘 다 없으면 운영체제 환경 변수를 쓴다.

| 키 | 설명 |
|---|---|
| `DB_URL` | 예: `jdbc:mysql://localhost:3306/jobslab` |
| `DB_USERNAME` | DB 사용자 이름 |
| `DB_PASSWORD` | DB 비밀번호 |
| `AI_API_KEY` | 생성형 AI API 키. 비워 두어도 서버는 뜬다. |
| `PUBLIC_DATA_SERVICE_KEY` | 공공데이터포털 서비스 키. 비워 두어도 서버는 뜬다. |
| `CAREERNET_API_KEY` | 커리어넷 API 키. 비워 두어도 서버는 뜬다. |

`.env`는 `.gitignore`에 들어 있다. 실제 값은 커밋하지 않는다.

### 2. 실행·빌드

`backend/` 폴더에서 실행한다. 서버는 `http://localhost:8080`에서 뜬다.

```bash
./gradlew bootRun   # 서버 실행 (Windows cmd: gradlew.bat bootRun)
./gradlew build     # 컴파일 + 테스트 + jar 생성
```

- `./gradlew build`는 MySQL이 꺼져 있어도, `.env`가 없어도 통과한다. 일반 테스트는 `test` 프로필의 H2에 루트 스키마와 사전 시드를 적용한다.
- `bootRun`은 MySQL이 떠 있고 `DB_*` 값이 있어야 한다.
- 기존 DB는 최신 `schema.sql`의 `users` 등 필요한 테이블을 별도 마이그레이션으로 적용해야 한다. 기존 `app_user` 계정은 자동 이전하지 않으므로 ID 충돌과 외래 키를 확인한 뒤 이전한다.
- 떠 있는지 확인하려면 `GET /api/health`를 부른다. `{"status":"UP"}`이 오면 된다.

### 3. 초기 스키마와 사전 시드

저장소 루트의 `docker-compose.yml`로 MySQL 8.4를 띄우면 아래 두 파일과 공고 40건 시드가 처음 한 번 자동으로 들어간다. (`docker compose up -d`, 루트 README 5.3)

직접 설치한 MySQL 8.4를 쓸 때는 빈 데이터베이스를 만들고, 해당 DB를 선택한 MySQL 클라이언트에서 저장소 루트를 기준으로 한 번만 실행한다.

```sql
SOURCE schema.sql;
SOURCE data/seed/dictionary_v1/seed_dictionary_v1.sql;
```

두 파일은 초기 설치용이며 재실행이나 기존 DB의 스키마 변경을 처리하지 않는다. 운영 데이터에 적용하기 전에는 별도 마이그레이션과 검토가 필요하다. MySQL에는 스키마가 자동 적용되지 않는다. `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`를 해당 DB에 맞게 설정한다.

실제 MySQL Mapper 통합 테스트는 위 스키마와 시드만 적재된 별도 DB를 사용한다. DB 환경 변수 외에 `JOBSLAB_DB_INTEGRATION_TEST=true`를 설정한 뒤 `./gradlew test`를 실행한다. 설정하지 않으면 기존 DB 없는 테스트만 실행한다.

## 패키지 구조

```text
com.ssafy.jobslab
├─ JobslabApplication
├─ global
│  ├─ client      외부 API 클라이언트 (공공데이터, AI, 커리어넷)
│  ├─ config      SecurityConfig, OpenApiConfig
│  ├─ controller  HealthController
│  └─ error       ErrorResponse, GlobalExceptionHandler
└─ domain         도메인별 패키지 (아직 비어 있다)
                  user, experience, checkin, job, analysis, ai,
                  experiment, posting, home, community, challenge

src/main/resources
├─ application.yml
└─ mapper/        MyBatis 매퍼 XML (mapper/**/*.xml)
```

도메인 패키지는 `controller`, `service`, `mapper`, `dto` 하위 패키지를 둔다.
외부 API 클라이언트는 `global/client`에 둔다. 키는 `application.yml`의 `app.*`에서 읽고, AI 키는 백엔드에서만 쓴다.

### 계층 규칙

`Controller` → `Service` → `Mapper` 순서로만 호출한다.

- Controller는 요청·응답 변환과 입력 검증(`@Valid`)만 맡는다. SQL이나 비즈니스 규칙을 두지 않는다.
- Service는 비즈니스 규칙과 트랜잭션을 맡는다.
- Mapper는 SQL만 맡는다. 다른 Mapper나 Service를 부르지 않는다.
- Controller가 Mapper를 직접 부르지 않는다.
- 다른 도메인의 데이터가 필요하면 그 도메인의 Service를 거친다.

### 오류 응답

모든 오류는 아래 형식이다. (API 명세 1.3절)

```json
{ "code": "VALIDATION_FAILED", "message": "입력값을 확인해 주세요.", "fieldErrors": [ { "field": "task", "reason": "필수값" } ], "requestId": "a1b2c3d4" }
```

- 입력 검증 실패는 400, 로그인 안 함은 401, 권한 부족은 403, 그 밖의 예외는 500이다.
- 도메인 오류는 `code`를 `EXPERIENCE_NOT_FOUND`처럼 정해 `ErrorResponse`로 돌려준다.

## API 문서 (Swagger)

서버를 띄운 뒤 아래 주소를 연다. 로그인 없이 볼 수 있다.

- Swagger UI: `http://localhost:8080/swagger-ui.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`

## 인증·보안

### 세션

- 로그인하면 세션 쿠키 `JSESSIONID`로 로그인 상태를 유지한다. 쿠키는 `HttpOnly`다.
- Spring Security 6 이후로는 로그인 처리 코드가 `SecurityContext`를 세션에 직접 저장해야 한다. (`SecurityContextRepository.saveContext`) 로그인 API를 만들 때 빠뜨리지 않는다.
- `formLogin`과 `httpBasic`은 끄고, 로그인 API는 `/api/auth/**`에 직접 만든다.
- 인증이 필요한 요청에 로그인이 없으면 로그인 페이지로 보내지 않고 401 JSON을 준다. 권한이 부족하면 403 JSON을 준다.

### 접근 규칙

| 경로 | 규칙 |
|---|---|
| `/api/auth/**`, `/api/health` | 누구나 |
| GET `/api/job-roles/**`, `/api/postings/**`, `/api/posts/**` | 누구나 |
| Swagger 경로 | 누구나 |
| `/api/admin/**` | ADMIN만 |
| 그 밖의 `/api/**` | 로그인 필요 |
| `/api/**` 밖의 경로 | 막음 |

### CSRF

- 쿠키 `XSRF-TOKEN`(JS가 읽을 수 있다)에 토큰이 담긴다. 첫 GET 응답에서 내려간다.
- POST·PUT·PATCH·DELETE는 그 값을 헤더 `X-XSRF-TOKEN`에 실어 보내야 한다. 없으면 403이다.
- 로그인(`/api/auth/**`)도 CSRF 대상이다. 프런트는 로그인 전에 아무 GET(예: `/api/health`)을 한 번 불러 쿠키를 받는다.
- 로그인 안 한 상태에서 토큰 없이 변경 요청을 보내면 401이 아니라 403이 온다. CSRF 검사가 먼저이기 때문이다.

### CORS

- `http://localhost:5173`만 허용하고 쿠키를 함께 보낸다. (`allowCredentials`)
- 프런트는 요청에 `credentials: 'include'`(axios는 `withCredentials: true`)를 켜야 한다.
- 허용 헤더는 `Content-Type`, `Accept`, `X-XSRF-TOKEN`, `Idempotency-Key`다.
