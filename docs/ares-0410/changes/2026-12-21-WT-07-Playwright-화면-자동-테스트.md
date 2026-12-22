# Playwright 화면 자동 테스트 (2026-12-21)

- 날짜: 2026-12-21
- WBS: WT-07
- 기록 주체: ares-0410 (유예린)
- 상태: 코드 반영 (앱 화면·서버 변경 없음)

## 목적

화면 확인을 사람이 매번 손으로 하지 않게 한다. 지금까지 단위 테스트는 `package.json`에 `test` 스크립트가 없어 CI가 건너뛰고 있었다.

## 바꾼 것

| 명령 (`frontend/`에서) | 하는 일 |
|---|---|
| `npm test` | 단위 테스트(`tests/*.test.mjs`). 스크립트가 생겨 기존 CI(PR Validation)와 배포 전 검증에서도 돈다 |
| `npm run test:e2e` | Playwright가 mock 서버를 띄우고 실제 브라우저로 화면을 확인한다 |
| `npm run test:all` | 위 두 가지를 차례로 |

- 처음 한 번은 `npm ci` 뒤 `npx playwright install chromium`으로 브라우저를 받는다.
- 화면 폭 360·390·1280px에서 각각 돈다. 설정은 `frontend/playwright.config.ts`.
- `e2e/screens.spec.ts`: 화면 22개가 오류와 가로 넘침 없이 열리는지, 서비스 소개가 로그인 없이 열리는지.
- `e2e/mobile-layout.spec.ts`: 도움말 버튼 숨김과 포커스, 진행 그래프 글자 크기, 경험 상세 제목 폭, 직무 비교 흐름.
- `.github/workflows/e2e.yml`: `frontend/`가 바뀐 master PR에서 Playwright를 돌린다. (12/22 일부 대체됨: PR에서는 [바뀐 테스트만](../../juhyung1/changes/2026-12-22-PR-화면-테스트-바뀐-것만.md) 돌린다)

## 선택 이유와 고려한 대안

- 기존 단위 테스트를 Playwright로 옮기지 않았다. 순수 규칙은 브라우저 없이 몇 초면 끝난다. Playwright는 브라우저가 있어야 알 수 있는 것만 맡는다.
- Playwright는 PR Validation과 다른 워크플로로 뒀다. 배포가 PR Validation을 다시 쓰므로 거기에 넣으면 화면 테스트가 흔들릴 때 발표 직전 배포가 막힌다. 대신 실패해도 자동 병합을 막지 않으니 PR에서 결과를 직접 봐야 한다.
- mock 데이터만 쓴다. 백엔드·DB·AI를 부르지 않아 AI 한도를 쓰지 않는다.

## 검증 결과

- `npm test` 1176개 통과, `npm run test:e2e` 84개 통과(28개 × 폭 3개).
- 모바일 수정 3개를 일부러 되돌리니 해당 테스트 3개가 실패했다.

## 확인하지 못하는 것

- 실제 휴대폰, iPhone Safari, 운영 데이터와 백엔드 연동은 이 테스트로 확인되지 않는다.
