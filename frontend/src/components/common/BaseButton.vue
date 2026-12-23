<script setup lang="ts">
import { computed, onScopeDispose, ref, useAttrs, useId, watch } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { cn } from '@/utils/cn'
import { useDelayedFlag } from '@/composables/useDelayedFlag'
import BaseIcon from './BaseIcon.vue'
import BaseSpinner from './BaseSpinner.vue'

// Figma "버튼 / BaseButton" 컴포넌트 세트: variant(primary·secondary·ghost·danger) × size(sm·md·lg) × state(default·hover·disabled·loading).
// 최종 화면 프레임에는 이 세트와 값이 다른 손으로 그린 버튼(모서리 9·여백 18×11)도 있었지만, 값이 어긋나면 컴포넌트 세트를 따른다는
// 결정에 따라 세트 값 하나로 통일했다(docs/inji0212/changes/2026-12-06-Figma-결정-반영-임시-UI.md 1절).
// to 를 주면 <a>(RouterLink)로 그려 링크 안에 버튼을 넣는 일(잘못된 HTML)을 피한다.
interface Props {
  variant?: 'create' | 'primary' | 'secondary' | 'ghost' | 'danger' | 'plain' | 'inverse'
  size?: 'sm' | 'md' | 'lg'
  type?: 'button' | 'submit' | 'reset'
  to?: RouteLocationRaw
  href?: string // 밖으로 나가는 주소: <a> 를 새 탭으로 연다(noopener)
  loading?: boolean
  loadingText?: string // 처리 중에 라벨 대신 보여 줄 문구("전송 중…"). 없으면 스피너 + 원래 라벨
  success?: boolean // 저장이 끝나면 true 로 준다. successText 가 있으면 1.2초 동안 그 문구로 바뀐다
  successText?: string // 저장 끝 확인 문구("저장됨")
  disabled?: boolean
  /** 비활성인 이유("제목을 입력해 주세요"). 주면 버튼 아래에 작은 글로 보이고 aria-describedby 로 이어진다(처리 중에는 숨김) */
  disabledReason?: string
  block?: boolean
}

// disabledReason 을 주면 버튼과 안내 글을 한 상자(div)로 묶는다. 이때 class 는 상자에, 나머지 속성(onClick·aria-* 등)은 버튼에 간다.
defineOptions({ inheritAttrs: false })

const {
  variant = 'primary',
  size = 'md',
  type = 'button',
  to = undefined,
  href = undefined,
  loading = false,
  loadingText = undefined,
  success = false,
  successText = undefined,
  disabled = false,
  disabledReason = undefined,
  block = false,
} = defineProps<Props>()

// 버튼은 하는 일로 나눈다(12/22 사용자 결정: 모두 검정이던 것을 나눔). 한 화면에서 진한 버튼은 하나만 눈에 띄게 둔다.
//   create: 새로 쓰기·만들기(글쓰기·기록 작성·일정 추가). 둥근 버튼이고 앞에 "+" 아이콘이 저절로 붙는다
//     (12/23 사용자 결정). 글에 "+"를 직접 적지 않는다
//   primary: 저장·검색처럼 그 화면을 마무리하는 동작 · secondary: 옆에서 돕는 동작(옅은 테두리)
//   ghost·plain: 글자만 있는 가벼운 동작 · danger: 삭제·탈퇴 · inverse: 잉크 카드 위에 놓는 흰 버튼
const VARIANT_CLASSES = {
  create: 'rounded-full bg-primary-600 text-text-inverse shadow-sm hover:bg-primary-700',
  primary: 'bg-primary-600 text-text-inverse hover:bg-primary-700',
  secondary:
    'border border-line bg-surface text-ink hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700',
  ghost: 'bg-transparent text-primary-600 hover:bg-primary-50',
  danger: 'bg-danger-600 text-text-inverse hover:bg-danger-700',
  // 테두리·바탕 없는 검은 글자 버튼(실험 목록의 "실험 상세"·"회고 보기")
  plain: 'bg-transparent text-ink hover:bg-neutral-100',
  inverse: 'bg-white text-ink hover:bg-primary-50 hover:text-primary-700',
} as const

// sm 높이 32·안쪽 여백 12×4·글자 14, md 높이 40·16×8·16, lg 높이 48·24×12·18
const SIZE_CLASSES = {
  sm: 'min-h-8 px-3 py-1 text-sm',
  md: 'min-h-control px-4 py-2 text-md',
  lg: 'min-h-12 px-6 py-3 text-lg',
} as const

// 누르는 즉시 막아 중복 전송을 피하되, 스피너·문구는 0.3초 넘게 걸릴 때만 보여 준다(짧은 요청에 깜빡이지 않게).
const isDisabled = computed(() => disabled || loading)
const attrs = useAttrs()
const reasonId = useId()
const hasReasonSlot = computed(() => disabledReason !== undefined)
const isReasonShown = computed(() => disabled && !loading && Boolean(disabledReason))
// 이유 글을 화면이 따로 그리는 경우 그쪽에서 준 aria-describedby 를 그대로 남긴다.
const describedBy = computed(() =>
  isReasonShown.value ? reasonId : (attrs['aria-describedby'] as string | undefined),
)
const wrapperAttrs = computed(() => (hasReasonSlot.value ? { class: attrs.class } : {}))
const innerAttrs = computed(() => {
  if (!hasReasonSlot.value) return attrs
  return Object.fromEntries(Object.entries(attrs).filter(([name]) => name !== 'class'))
})
const isIndicatorShown = useDelayedFlag(() => loading)
// 처리 중 문구 층은 라벨 층과 같은 칸에 겹쳐 둔다. 버튼 너비가 둘 중 넓은 쪽으로 정해져 문구가 바뀌어도 너비가 튀지 않는다.
const hasLoadingLayer = computed(() => loading || loadingText !== undefined)
// 저장 끝 확인: success 가 true 가 되면 1.2초만 완료 문구 층을 보이고 바탕만 초록으로 바꾼다(크기·위치 움직임 없음, 같은 칸에 겹쳐 너비 유지).
const SUCCESS_SHOWN_MS = 1200
const isSuccessShown = ref(false)
let successTimer: ReturnType<typeof setTimeout> | undefined
function clearSuccessTimer() {
  if (successTimer !== undefined) {
    clearTimeout(successTimer)
    successTimer = undefined
  }
}
watch(
  () => success && successText !== undefined,
  (now) => {
    clearSuccessTimer()
    isSuccessShown.value = now
    if (now) {
      successTimer = setTimeout(() => {
        successTimer = undefined
        isSuccessShown.value = false
      }, SUCCESS_SHOWN_MS)
    }
  },
  { immediate: true },
)
onScopeDispose(clearSuccessTimer)
const hasLayers = computed(() => hasLoadingLayer.value || successText !== undefined)
const hasPlus = computed(() => variant === 'create')
const spinnerSize = computed(() => (size === 'sm' ? 'xs' : 'sm'))
// 흰 스피너는 진한 바탕(primary·danger)에서만 보인다. 밝은 바탕 버튼은 기본 톤을 쓴다.
const isSolid = computed(() => ['create', 'primary', 'danger'].includes(variant))
const spinnerTone = computed(() => (isSolid.value ? 'inverse' : 'default'))
const LAYER_CLASSES =
  'col-start-1 row-start-1 inline-flex items-center justify-center gap-2 transition-opacity duration-fast ease-out-soft'

const classes = computed(() =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-md font-component font-medium whitespace-nowrap no-underline transition duration-fast ease-out-soft active:scale-98',
    isSuccessShown.value && isSolid.value
      ? 'bg-success-600 text-text-inverse hover:bg-success-600'
      : VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    // 글자 크기 뒤에 둔다: 앞에 두면 tailwind-merge 가 text-* 를 줄 높이도 정하는 클래스로 보고 leading-none 을 지운다
    'leading-none',
    isDisabled.value && 'pointer-events-none opacity-50',
    block && 'flex w-full',
  ),
)
</script>

<template>
  <!-- 동적 component 에 Fragment 를 넘기면 자식이 그려지지 않는다. 안내 글이 없을 땐 display:contents 로 상자를 없는 것처럼 둔다 -->
  <div
    v-bind="wrapperAttrs"
    :class="
      hasReasonSlot
        ? cn('flex flex-col gap-1', block ? 'items-stretch' : 'items-start')
        : 'contents'
    "
  >
    <!-- 처리 중 안내는 버튼 밖 한 곳에서만 읽는다(버튼 안에 두면 이름에 섞인다). 눈에는 보이지 않는다 -->
    <span v-if="loading && to === undefined && href === undefined" class="sr-only" role="status">{{
      loadingText ?? '처리 중'
    }}</span>
    <RouterLink
      v-if="to !== undefined"
      v-bind="innerAttrs"
      :to="to"
      :class="classes"
      :aria-disabled="isDisabled || undefined"
    >
      <BaseIcon v-if="hasPlus" name="plus" class="size-[1em]" />
      <slot />
    </RouterLink>
    <a
      v-else-if="href !== undefined"
      v-bind="innerAttrs"
      :href="href"
      :class="classes"
      target="_blank"
      rel="noopener noreferrer"
    >
      <BaseIcon v-if="hasPlus" name="plus" class="size-[1em]" />
      <slot />
      <span class="sr-only"> (새 탭에서 열려요)</span>
    </a>
    <button
      v-else
      v-bind="innerAttrs"
      :class="classes"
      :type="type"
      :disabled="isDisabled"
      :aria-busy="loading || undefined"
      :aria-describedby="describedBy"
    >
      <span v-if="hasLayers" class="inline-grid">
        <!-- 라벨 층은 처리 중에도 이름으로 남긴다("등록"). 처리 중 층은 눈으로만 보고 이름에서 빼고, 완료 층이 이름이 되는 동안(성공)에는 라벨 층을 이름에서 뺀다("저장됨") -->
        <span
          :class="cn(LAYER_CLASSES, (isIndicatorShown || isSuccessShown) && 'opacity-0')"
          :aria-hidden="isSuccessShown || undefined"
        >
          <BaseIcon v-if="hasPlus" name="plus" class="size-[1em]" />
          <slot />
        </span>
        <span :class="cn(LAYER_CLASSES, !isIndicatorShown && 'opacity-0')" aria-hidden="true">
          <BaseSpinner :size="spinnerSize" :tone="spinnerTone" label="" />
          <span v-if="loadingText !== undefined">{{ loadingText }}</span>
          <slot v-else />
        </span>
        <span
          v-if="successText !== undefined"
          :class="cn(LAYER_CLASSES, !isSuccessShown && 'opacity-0')"
          :aria-hidden="!isSuccessShown || undefined"
          :role="isSuccessShown ? 'status' : undefined"
        >
          {{ successText }}
        </span>
      </span>
      <template v-else>
        <BaseIcon v-if="hasPlus" name="plus" class="size-[1em]" />
        <slot />
      </template>
    </button>
    <span v-if="isReasonShown" :id="reasonId" class="text-xs text-text-muted">{{
      disabledReason
    }}</span>
  </div>
</template>
