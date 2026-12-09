# 제목 글꼴을 Jalnan Gothic 으로 바꿈 (2026-12-09)

- 한 줄 요약: Figma 에서 제목 글꼴이 Jalnan 2 → Jalnan Gothic(잘난고딕)으로 바뀌어 프론트의 제목 글꼴 토큰과 파일을 맞췄다.
- 브랜치: `feature/front-design-develop`(처음 `feature/front-heading-font-jalnan-gothic` 에서 만들었다가 합침)
- 기준: Figma "서체 역할"의 제목 글꼴(이인지 확인: Jalnan Gothic)

## 개념
- 제목 글꼴은 `--ds-font-heading` 토큰 하나가 정한다(`styles/tokens.css`). `main.css` 가 `font-heading` 이름을 붙이고, 컴포넌트는 `font-heading` 만 쓴다. 그래서 글꼴을 바꿀 때 화면 파일은 건드리지 않고 토큰과 `@font-face` 만 바꾼다.
- Jalnan Gothic 도 굵기가 하나(400)뿐이다. `@font-face` 굵기 범위를 100~900 으로 선언해 `font-bold` 를 써도 브라우저가 굵게 흉내 내지 않게 했다(Jalnan 2 와 같은 처리).

## 바뀐 것
- `frontend/public/fonts/JalnanGothic.woff2`(새), `JalnanGothic-LICENSE.txt`(새). 공식 배포처(gccompany.co.kr/font)의 `JalnanGothicTTF.ttf` 를 WOFF2 로만 바꿨다(글리프 그대로, 12,362자). 이전 `Jalnan2.woff2`·라이선스 파일은 지웠다.
- `styles/tokens.css`: `--ds-font-heading` 첫 글꼴을 `'Jalnan Gothic'` 으로.
- `styles/fonts.css`: `@font-face` 패밀리·파일 경로, 설명 주석.
- `index.html`: 미리 불러오기(preload) 경로.
- 주석·문서: `main.css`, `BasePageHeader`·`AnalysisCardTitle`·`BaseModal`·`ExperimentDetailHeader`·`ExperimentListItem` 의 글꼴 설명, `frontend/CLAUDE.md` 글꼴 줄.
- 지난 날짜의 옛 기록(2026-12-06 문서들)은 그때 사실이라 고치지 않았다.

## 라이선스
- 글꼴 파일 name 테이블 문구: 개인·법인 모두 무료이고 수정·재배포가 자유롭다. 저작권은 (주)여기어때컴퍼니(디자인 Sandoll). 출처는 라이선스 파일에 적었다.

## 확인 필요
- 글자 폭이 Jalnan 2 와 달라 큰 제목의 줄바꿈이 달라질 수 있다. 화면별 확인은 이인지가 직접 비교 중이다(5173 새 폰트 · 5180 이전 폰트).
- 번들 크기: 글꼴 파일이 Jalnan 2(약 3.7MB TTF → woff2)에서 Jalnan Gothic woff2 368,020 B 로 바뀌었다.

## 검증
type-check, oxlint, eslint, build 통과, `node --test tests` 667개 통과.
