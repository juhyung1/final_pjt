<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { navigableTabs, nextTabIndex } from '@/utils/tabKeys'
import { cn } from '@/utils/cn'

// S-20 공고 상세 탭 줄: 상단바 아래에 붙고(sticky), 좁은 화면에서는 가로로 스크롤한다.
// 360px 폭에서 세 탭이 넘치지 않게 좁은 화면만 좌우 여백을 12px 로 줄인다(누르는 높이 44px 은 그대로).
// role=tablist/tab, 좌우 화살표·Home·End 로 이동하고 포커스된 탭이 곧 선택된다(자동 활성).
export interface PostingTabItem {
  value: string
  label: string
  /** 넓은 화면(lg)에서 숨길 탭: 사이드가 따로 보이는 항목 */
  mobileOnly?: boolean
}
interface Props {
  tabs: PostingTabItem[]
  modelValue: string
  idPrefix: string
}
const { tabs, modelValue, idPrefix } = defineProps<Props>()
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

// 본문을 내려 읽다가 탭을 바꾸면 새 탭의 첫 줄이 탭 줄 바로 아래에 오게 올린다. 탭 줄이 아직 붙지 않았으면 그대로 둔다.
const PANEL_GAP = 24
const bar = useTemplateRef<HTMLElement>('bar')
watch(
  () => modelValue,
  (value) => {
    const panel = document.getElementById(`${idPrefix}-panel-${value}`)
    if (!panel || !bar.value) return
    const over = panel.getBoundingClientRect().top - bar.value.getBoundingClientRect().bottom
    if (over < 0) window.scrollBy({ top: over - PANEL_GAP, behavior: 'instant' })
  },
  { flush: 'post' },
)

// lg 이상에서는 mobileOnly 탭이 display:none 이라 키보드 이동에서 뺀다(숨은 버튼에는 포커스가 갈 수 없다).
function onKeydown(event: KeyboardEvent, item: PostingTabItem) {
  const isDesktop = window.matchMedia('(min-width: 1024px)').matches
  const list = navigableTabs(tabs, isDesktop)
  const current = list.findIndex((t) => t.value === item.value)
  const next = nextTabIndex(event.key, current < 0 ? 0 : current, list.length)
  if (next === null) return
  event.preventDefault()
  emit('update:modelValue', list[next].value)
  document.getElementById(`${idPrefix}-tab-${list[next].value}`)?.focus()
}
</script>

<template>
  <div ref="bar" class="sticky top-header z-sticky -mx-1 bg-bg px-1 pt-1">
    <div
      class="flex gap-1 overflow-x-auto border-b border-line"
      role="tablist"
      aria-label="공고 상세 구역"
    >
      <button
        v-for="item in tabs"
        :id="`${idPrefix}-tab-${item.value}`"
        :key="item.value"
        type="button"
        role="tab"
        :aria-selected="modelValue === item.value"
        :aria-controls="`${idPrefix}-panel-${item.value}`"
        :tabindex="modelValue === item.value ? 0 : -1"
        :class="
          cn(
            'shrink-0 border-b-2 px-3 py-2.5 font-component text-md whitespace-nowrap sm:px-4',
            modelValue === item.value
              ? 'border-primary-600 font-semibold text-primary-700'
              : 'border-transparent text-ink-soft',
            item.mobileOnly && 'lg:hidden',
          )
        "
        @click="emit('update:modelValue', item.value)"
        @keydown="onKeydown($event, item)"
      >
        {{ item.label }}
      </button>
    </div>
  </div>
</template>
