# 프론트엔드 작업 규칙 (Vue 3 + TypeScript + Tailwind CSS)

피그마 디자인을 프론트엔드로 옮길 때 일관된 구조와 타입 안정성을 지키기 위한 규칙이다. 작업 시작 전 [팀 핸드북](../docs/TEAM_HANDBOOK.md)과 [기능과 기록 찾아보기](../docs/OWNERSHIP.md)의 AI 작업 절차도 함께 따른다.

기술 스택: Vue 3 (`<script setup lang="ts">`), TypeScript, Tailwind CSS, Pinia, Vue Router, Vite.

## 1. 폴더 구조 (`frontend/src/`)
| 폴더 | 역할 |
|---|---|
| `assets/` | 이미지, 폰트, SVG 아이콘 |
| `styles/` | `main.css`: Tailwind 지시어와 `@theme` 또는 CSS 변수(피그마 토큰) 정의 |
| `components/common/` | 도메인과 무관한 순수 공통 UI. 파일 이름은 `Base` 접두사 (`BaseButton.vue`, `BaseInput.vue`) |
| `features/[기능명]/` | 특정 기능 전용 모듈. 하위 폴더: `components/`, `composables/`, `api/`, `types/` |
| `composables/` | 전역에서 재사용하는 Vue 상태·로직. 이름은 `use`로 시작 (`useModal.ts`) |
| `utils/` | Vue 반응형(`ref`, `reactive`)을 쓰지 않는 순수 TS 헬퍼 (`formatDate.ts`) |
| `types/` | 전역 공통 인터페이스·타입 (`common.ts`, `api.ts`) |
| `views/` | 라우터에 연결되는 페이지. 조립만 하고 로직은 feature·composable로 뺀다 |

- 한 기능에서만 쓰면 `features/[기능명]/`, 여러 기능에서 쓰면 `components/common/`·`composables/`·`utils/`·`types/`로 둔다.
- `router/`, `stores/`(Pinia)는 기존 위치를 유지한다.

## 2. TypeScript 컨벤션
- `any` 타입은 금지한다. 모르는 값은 `unknown`으로 받고 좁혀서 쓴다.
- `defineProps`와 `defineEmits`는 반드시 제네릭 문법으로 타입을 명시한다.
  ```ts
  interface Props { label: string; isLoading?: boolean }
  const props = defineProps<Props>()
  const emit = defineEmits<{ (e: 'submit', value: string): void }>()
  ```
- API 응답 데이터와 도메인 모델은 `types/`(전역) 또는 `features/[기능명]/types/`에 `interface`·`type`으로 분리한다. 컴포넌트·API 파일 안에 인라인으로 쓰지 않는다.

## 3. Tailwind CSS와 컴포넌트 컨벤션
- 임의 값(Arbitrary values) 남용 금지: `bg-[#3B82F6]`, `text-[15px]` 같은 표기를 쓰지 않는다. 피그마 디자인 토큰으로 `main.css`에 정의한 테마 클래스(`bg-primary`, `text-body-md`)만 쓴다. 필요한 토큰이 없으면 임의 값으로 때우지 말고 토큰 추가를 먼저 요청한다.
- 조건부 클래스는 템플릿 리터럴로 이어 붙이지 않고 `clsx` 또는 `tailwind-merge` 유틸을 쓴다.
- 단일 책임: 컴포넌트가 150줄을 넘으면 하위 컴포넌트로 나누고, 비즈니스 로직은 `composables/`나 `utils/`로 뺀다.
- 네이밍: 컴포넌트 파일은 `PascalCase.vue`, TS 파일은 `camelCase.ts`, Boolean 변수는 `is`·`has`·`can` 접두사를 쓴다.

## 4. 기존 코드와의 관계
- 앱 화면은 모두 옮겼다(2단계 끝). 도구(TypeScript 6.0, vue-tsc, Tailwind 4, clsx, tailwind-merge)와 ESLint·빌드 설정, 화면별 이관 현황은 [이관 기록](../docs/inji0212/changes/2026-12-06-프론트엔드-TS-Tailwind-이관-첫-단계.md)부터 이어진 기록(마지막: [최종 검수](../docs/inji0212/changes/2026-12-06-프론트엔드-TS-Tailwind-이관-최종-검수.md))에 있다. 남은 JS 는 `src/api/mock/` 뿐이고, 앱 TS 가 쓰는 `adapter.js` 의 타입은 `adapter.d.ts` 로 선언한다(`allowJs` 는 꺼 둠).
- 디자인 값은 `src/styles/tokens.css` 의 `--ds-*` 에만 적는다. `src/styles/main.css` 의 `@theme inline` 이 이름만 붙인다. 토큰을 더하면 `src/utils/cn.ts` 의 토큰 이름 목록도 고친다.
- 새 공통 UI 는 `components/common/` 에 만든다. 옛 `components/base/` 는 사용처가 없어져 지웠다.
- 전역 CSS 는 `@layer base` 안에만 추가한다. 레이어 밖 CSS 는 Tailwind 유틸리티를 이긴다. preflight 는 쓰지 않으므로(켜면 체크박스 여백·버튼 안쪽 여백이 달라진다. 최종 검수 기록 참고) 맨 `<button>` 은 `BaseTextButton`·`BaseCloseButton` 을 쓴다.
- 클래스에서 새 글꼴 굵기를 쓰면 `index.html` 의 Google Fonts 링크에도 그 굵기를 넣는다(없으면 가까운 굵기로 그려진다). 헤더 높이처럼 같은 값을 클래스와 CSS 변수에 이중으로 적지 않는다.
- 아직 안 옮긴 파일(`api/mock/*.js`)은 방식을 따르되, 건드리는 김에 한꺼번에 바꾸지 않는다. 한 PR 에서 여러 화면을 옮기지 않는다.
