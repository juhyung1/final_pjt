<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { cn } from '@/utils/cn'
import { listKeyTarget } from '@/utils/dateInput'

// 날짜 선택 창의 연도·월 목록(3열). 브라우저의 스크롤 상자라 스크롤 막대가 위치를 따라 움직인다.
// 높이는 날짜 화면과 같고 4줄(12개)이 꽉 찬다. 넘치는 연도는 줄 단위로 스크롤한다.
// 열 때 고른 항목이 둘째 줄에 오게 스크롤한다. 방향키로 옮기면 브라우저가 초점을 따라 스크롤한다.
interface Item {
  value: number
  label: string
  /** 화면 낭독기가 읽는 이름. 없으면 label */
  name?: string
  disabled: boolean
}
interface Props {
  label: string
  items: Item[]
  selected: number
}

const { label, items, selected } = defineProps<Props>()
defineEmits<{ (e: 'pick', value: number): void }>()

const COLS = 3
const listRef = ref<HTMLElement | null>(null)
const enabled = computed(() => items.filter((item) => !item.disabled))
const focused = ref(selected)
watch(
  () => selected,
  (value) => (focused.value = value),
)

onMounted(() => {
  const list = listRef.value
  const item = list?.querySelector<HTMLElement>('[data-cursor]')
  // 4px 어긋난 값은 scroll-snap 이 줄 경계에 맞춘다
  if (list && item) list.scrollTop = item.offsetTop - item.offsetHeight
})

function onKeydown(event: KeyboardEvent) {
  const list = enabled.value
  const index = list.findIndex((item) => item.value === focused.value)
  const next = listKeyTarget(index, event.key, COLS, list.length)
  if (next === null) return
  event.preventDefault()
  focused.value = list[next].value
  listRef.value?.querySelector<HTMLElement>(`[data-value="${focused.value}"]`)?.focus()
}
</script>

<template>
  <div
    ref="listRef"
    class="relative grid h-full snap-y snap-mandatory grid-cols-3 content-start gap-1 overflow-y-auto overscroll-contain"
    role="listbox"
    :aria-label="label"
    tabindex="-1"
    @keydown="onKeydown"
  >
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      role="option"
      :class="
        cn(
          'h-16 snap-start rounded-md text-sm disabled:cursor-default disabled:text-neutral-300',
          item.value === selected
            ? 'bg-primary-600 font-bold text-text-inverse'
            : 'enabled:hover:bg-primary-50',
        )
      "
      :data-value="item.value"
      :aria-label="item.name"
      :data-cursor="item.value === focused ? '' : undefined"
      :tabindex="item.value === focused ? 0 : -1"
      :disabled="item.disabled"
      :aria-selected="item.value === selected"
      @click="$emit('pick', item.value)"
    >
      {{ item.label }}
    </button>
  </div>
</template>
