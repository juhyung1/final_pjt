# 제철 한 상

지도에서 이달의 식재료를 발견하고, 집에 있는 재료로 오늘 만들 요리를 고르는 서비스.
SSAFY 16기 서울 15반 최종 관통 프로젝트 (2인 팀, 2026.11.16 ~ 12.24)

> 이 README는 최종 보고서 틀을 겸한다. `TODO` 표시는 마무리 주간(12/21~24)에 채운다.

## 1. 프로젝트 개요
| 항목 | 내용 |
|---|---|
| 주제 | 자율 주제(냠냠코치 구조 유지, 데이터셋을 제철 식재료·레시피로 변경) |
| 핵심 흐름 | 월 변경 → 산지 확인 → 보유 재료 기반 레시피 추천 → 내 레시피로 복사·수정 → 챌린지 후기 |
| 팀 | 팀원1: 지도·레시피·AI·챌린지 운영 / 팀원2: 회원·커뮤니티·팔로우·데이터 적재·챌린지 참여 |

## 2. 기술 스택
| 구분 | 사용 기술 |
|---|---|
| Back-End | Java 17, Spring Boot 3.5, Spring Security + JWT, MyBatis, Maven |
| Front-End | Vue 3, Vite, Vue Router, Pinia, Axios |
| DB | MySQL 8 |
| 외부 연동 | 공공데이터포털(이달의 식재료), 식품안전나라(조리식품 레시피 DB), 카카오맵, 생성형 AI |
| 협업 | GitLab, STS, VS Code, MySQL Workbench |

## 3. 폴더 구조
```
backend/    Spring Boot REST API (com.jecheol.<기능>.controller|service|mapper|dto)
frontend/   Vue 3 SPA (src/api, router/routes, stores, views/<기능>)
db/         schema.sql(테이블 19개), dev-seed.sql(개발·검산용)
data/       직접 확보한 데이터셋(산지 CSV 등)
docs/       api-contract.md, erd.md, conventions.md
```

## 4. 실행 방법 (로컬)
### 준비물
JDK 17 이상, Maven 3.9(또는 STS 내장), Node 20 이상, Docker(또는 로컬 MySQL 8)

### ① DB
```bash
cp .env.example .env            # 값 확인 (DB_NAME은 jecheol 유지)
docker compose up -d            # 최초 실행 시 schema.sql → dev-seed.sql 자동 실행
# 처음부터 다시: docker compose down -v && docker compose up -d
```
Docker 없이: `mysql -u root -p < db/schema.sql && mysql -u root -p < db/dev-seed.sql`
(이때는 jecheol DB에 접근할 계정을 만들고 .env의 DB_USERNAME/DB_PASSWORD를 맞춘다)

### ② Backend (http://localhost:8080)
```bash
cd backend
mvn test                        # 테스트
mvn spring-boot:run             # 실행 (.env 값은 환경 변수로 넘기거나 application-local.yml 사용)
```
- 개인 설정: `src/main/resources/application-local.yml.example` → `application-local.yml` 복사(커밋 금지)
- 확인: `curl "http://localhost:8080/api/seasons?month=11"` · API 문서 http://localhost:8080/swagger-ui.html

### ③ Frontend (http://localhost:5173)
```bash
cd frontend
npm install
npm run dev                     # /api 요청은 8080으로 프록시
```

### 개발용 계정 (dev-seed)
| 아이디 | 비밀번호 | 역할 |
|---|---|---|
| admin | dev-admin-1234 | ADMIN |
| member1, member2 | dev-member-1234 | MEMBER |

## 5. 아키텍처
- 일반 요청: Vue → REST Controller → Service(업무 규칙·트랜잭션) → MyBatis Mapper → MySQL
- 인증: HttpOnly 쿠키 JWT(Access 30분 / Refresh 7일), `users.token_version`으로 로그아웃·탈퇴 즉시 무효화, 쓰기 요청 CSRF 토큰
- 공공데이터: 수집은 별도 실행 프로필로 DB에 upsert, 화면은 DB만 읽음
- AI: 서버가 조건만 추출 → DB 후보만 반환, 장애 시 기본 추천으로 대체
- TODO: 아키텍처 그림, 배포 구성

## 6. 설계 문서
- 요구사항·API: [docs/api-contract.md](docs/api-contract.md)
- ERD: [docs/erd.md](docs/erd.md), [db/schema.sql](db/schema.sql)
- 협업 규칙: [docs/conventions.md](docs/conventions.md)
- TODO: 요구사항 정의서, Use-Case, WBS, Gantt, 화면 설계서

## 7. 데이터 출처
| 데이터 | 출처 | 비고 |
|---|---|---|
| 월별 식재료 | 농촌진흥청 국립식량과학원 '농식품 이달의 식재료 목록정보' (공공데이터포털) | 이용허락범위 제한 없음 |
| 레시피 | 식품의약품안전처 '조리식품의 레시피 DB'(COOKRCP01) | |
| 산지 | 팀이 근거 URL과 함께 직접 정리한 CSV (data/) | |
| 시군구 좌표 | 통계청 SGIS 행정경계 기반 중심점 (vuski/admdongkor, CC BY 4.0) | 출처표시 |

## 8. 외부 API·생성형 AI 활용
TODO: 사용한 프롬프트, 입력·출력 형식, 검증 방법

## 9. 테스트 결과
TODO: 12/20 최종 인수 체크리스트 결과

## 10. 팀원별 느낀점
- 팀원1: TODO
- 팀원2: TODO
