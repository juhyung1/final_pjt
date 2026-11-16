# 협업 규칙

## 브랜치
```
main      ← 배포·완료 태그만 (v0.1 11/27, v0.5 12/11, v1.0 12/20)
 └ develop  ← 통합. 금요일 시연 후 main으로 머지
    └ feature/#12-season-map   ← 이슈 1개 = 브랜치 1개 = MR 1개
```
- main·develop 직접 push 금지(GitLab 보호 브랜치)
- MR 전에 develop을 받아 자기 브랜치에서 충돌 해결 → 상대가 확인 후 머지
- 버그는 `fix/#이슈-요약`

## 커밋 메시지
`feat|fix|docs|refactor|test|chore: 요약 (#이슈)`
예: `feat: 월별 제철 재료 조회 API (#12)`

## 충돌이 잦은 파일
| 파일 | 규칙 |
|---|---|
| backend/pom.xml, frontend/package.json | 의존성 추가는 별도 MR |
| frontend/src/router/ | 기능별 라우트 파일(`routes/*.js`)만 추가, index.js는 import만 |
| application.yml | 공통 설정은 첫 주 고정. 개인 값은 application-local.yml(커밋 안 함) |
| db/schema.sql | 수정 전 상대에게 알리고 같은 MR에서 docs/erd.md도 수정 |

## 백엔드 패키지
```
com.jecheol
├─ global/      공통: config, error, response, security  (팀원2가 뼈대 관리)
├─ season/      팀원1   ├─ recipe/   팀원1   ├─ ai/  팀원1
├─ member/      팀원2   ├─ follow/   팀원2   ├─ community/ 팀원2
├─ challenge/   운영 팀원1 · 참여 팀원2
└─ importer/    공공데이터 수집 (import 프로필)  팀원2
```
각 기능 패키지: `controller / service / mapper / dto`. SQL은 `resources/mappers/<기능>/*.xml`.

- 오류는 `BusinessException(ErrorCode.X)`를 던지면 공통 형식으로 응답됨
- 목록은 `PageResponse.of(items, page, size, totalCount)`

## 프론트 폴더
```
src/
├─ api/          http.js(공통 Axios) + 기능별 모듈(seasonApi.js …)
├─ router/       index.js + routes/<기능>.js
├─ stores/       auth.js(공통) + 기능별 store
├─ views/<기능>/  페이지
├─ components/   common/ + <기능>/
└─ assets/
```
- API 호출은 반드시 `src/api/http.js`를 통해서(XSRF 헤더·401 재발급 처리)
