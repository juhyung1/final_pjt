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
- 현재 프론트는 JavaScript(`jsconfig.json`, `.js` 70개, `.vue` 88개)이고 TypeScript·Tailwind·clsx는 아직 없다. 이 문서는 목표 구조를 정한 것이다.
- 도구 설치(`typescript`, `vue-tsc`, `tailwindcss`, `clsx`, `tailwind-merge`)와 ESLint·빌드 설정, 기존 파일 이관은 이 문서와 별도로 프론트엔드 이관 작업 워크트리에서 진행한다. 이 규칙만 먼저 적어 둔 상태다.
- 이관이 끝나기 전에는 기존 파일의 방식(JS, 기존 스타일)을 따르고, 규칙에 맞추려고 한 PR에서 여러 파일을 한꺼번에 바꾸지 않는다.
