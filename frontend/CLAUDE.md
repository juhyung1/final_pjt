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
- 최종 기준은 Figma `final PJT > 최종 화면 및 스크린 플로우`다. 화면은 이 페이지와 똑같이 만든다. 화면 ↔ 라우트 ↔ Vue 파일 대응은 [Figma 화면 인벤토리](../docs/inji0212/decisions/2026-12-06-Figma-화면-인벤토리.md), 토큰·글꼴·브랜드·공통 컴포넌트는 [Figma 기반 기록](../docs/inji0212/changes/2026-12-06-Figma-기반-토큰-폰트-브랜드.md)에 있다.
- 디자인 값은 `src/styles/tokens.css` 의 `--ds-*` 에만 적는다. `src/styles/main.css` 의 `@theme inline` 이 이름만 붙인다. 토큰 이름은 Figma 변수 이름(웹 코드 이름)을 따른다(`bg-primary-600`, `text-text-muted`, `text-sm`, `rounded-md`, `shadow-lg`). Figma 에 변수가 없고 화면에만 쓰인 값은 `tokens.css` 의 "화면 값" 절에 용도 이름(`ink`, `line-card`, `chip-neutral` 등)으로 둔다. 토큰을 더하면 `src/utils/cn.ts` 의 토큰 이름 목록도 고친다.
- 글꼴은 Figma "서체 역할" 변수(최종 서체)를 따른다: 제목·컴포넌트 제목 `font-heading`=S-Core Dream, 첫 화면(랜딩)과 로고만 `font-brand`=Jalnan Gothic(첫 화면은 `.brand-type` 이 제목 글꼴을 바꾼다), 본문 `font-body`=NanumSquare Neo, 컴포넌트(버튼·메뉴·탭·배지) `font-component`=S-Core Dream. 가장 작은 글자는 11px, 굵기는 400(읽는 글)·500(버튼·메뉴)·600(제목·강조) 세 단계다. 숫자 전용 글꼴은 없다. `@font-face` 는 `src/styles/fonts.css`, 굵기 매핑(`font-semibold`·`font-bold` 가 Figma 가 정한 굵기 파일을 그림)도 거기에 적었다. Jalnan Gothic 은 굵기가 하나뿐이라 `font-bold` 를 붙여도 합성 굵기가 생기지 않는다. 글꼴 파일은 모두 `public/fonts/` 에 직접 두고(외부 CDN 없음, 라이선스 파일 포함) `index.html` 에는 주요 굵기 preload 만 둔다.
- 버튼·입력칸 값이 Figma 안에서 충돌하면 **컴포넌트 세트 값**을 따른다(사용자 결정). `BaseButton` 은 세트의 `sm·md·lg`(모서리 8, 안쪽 여백 12×4·16×8·24×12, 글자 14·16·18)와 `primary·secondary·ghost·danger`(+ 검은 글자 `plain`)만 쓴다. 입력칸(`BaseInput` 계열, `utils/field.ts`)은 모서리 8·안쪽 여백 12×8·글자 16·테두리 `border-strong`·라벨 14. 옛 `size="frame"`·`"frame-sm"`·`"frame-lg"`와 `variant="outline"`·`"outline-danger"`, 모서리 9 토큰은 없앴다. 근거는 [결정 반영 기록](../docs/inji0212/changes/2026-12-06-Figma-결정-반영-임시-UI.md).
- 본문 최대 너비는 `--ds-size-container-max` 1200 하나다(최종 화면 1200 폭 블록 127곳, 1280 은 0곳). `.container` 는 여기에 좌우 여백 120 둘을 더한 1440 이 최대다. 색은 원색(`--ds-color-blue-200`, tokens.css 안에서만)과 의미 이름(`primary-100`, 클래스는 이것만 쓴다) 두 층이고 의미 이름은 `var()` 로 원색을 가리키기만 한다.
- 2구간에서 모달에 `size="dialog"`(380, 입력 모달), 칩에 `tone="danger-inverse"`, 카드에 `padding="xs"`·`gap="md"`, 입력칸에 `suffix`, 보기 전환에 `BaseToggleGroup` 을 더했다. 근거는 [2구간 기록](../docs/inji0212/changes/2026-12-06-Figma-2구간-분석-실험.md).
- 3구간에서 공통 `BaseSearchBar`(검색 줄)·`BaseMonthCalendar`(월간 달력, `utils/calendar.ts`)·`BaseModal size="form"`(480)·`BaseButton href`(새 탭)를 더했고, 라우트 `meta.tint` 는 본문 바탕을 `bg-bg` 로 깐다(공고 상세·자소서·내 일정). 근거는 [3구간 기록](../docs/inji0212/changes/2026-12-06-Figma-3구간-공고-직무.md).
- 4구간에서 `BaseCard radius="lg"`(모서리 16·테두리 `line`, 홈·마이·프로필·팀·공유 카드)와 `BaseChipSelect`(여러 개 고르는 칩)를 더했고, 라우트 `meta.bleed` 는 본문 너비 제한을 풀고(로그인), `meta.header = 'minimal'` 은 비회원 상단바를 로고만으로 줄인다(공유 결과). 팔로우는 `features/follow/`, 홈 규칙은 `api/homeRules.ts`·`features/home/homeView.ts`. 근거는 [4구간 기록](../docs/inji0212/changes/2026-12-06-Figma-4구간-계정-팀-공유-팔로우.md).
- 새 공통 UI 는 `components/common/` 에 만든다. 값은 Figma 컴포넌트 세트(`화면` 페이지)를 따른다. 옛 `components/base/` 는 사용처가 없어져 지웠다.
- 전역 CSS 는 `@layer base` 안에만 추가한다. 레이어 밖 CSS 는 Tailwind 유틸리티를 이긴다. Tailwind preflight 는 켜져 있다(base 레이어 맨 앞). 그래서 맨 `<button>` 은 글꼴·색을 상속하고 테두리가 없으며, 링크는 밑줄이 없다. 모양은 `BaseButton`·`BaseTextButton`·`BaseCloseButton`·`BaseCheckbox`·`BaseRadio` 를 쓴다.
- 헤더 높이처럼 같은 값을 클래스와 CSS 변수에 이중으로 적지 않는다.
- 아직 안 옮긴 파일(`api/mock/*.js`)은 방식을 따르되, 건드리는 김에 한꺼번에 바꾸지 않는다. 한 PR 에서 여러 화면을 옮기지 않는다.
