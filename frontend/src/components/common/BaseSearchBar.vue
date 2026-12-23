<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { useDismissible } from '@/composables/useDismissible'
import { useRecentSearches } from '@/composables/useRecentSearches'
import { isEscape, isImeComposing } from '@/utils/keyboard'
import { cn } from '@/utils/cn'
import BaseIcon from './BaseIcon.vue'
import BaseInput from './BaseInput.vue'
import BrandSymbol from './BrandSymbol.vue'

// 검색창(12/23 사용자 결정): "검색" 버튼 없이 Enter 로 찾는다. 눈에 보이는 라벨이 없어서 스크린 리더용 이름은 label 로 따로 받는다.
// 왼쪽 안의 핏루트 표시를 누르면 reset 을 알린다(부모가 검색어와 필터를 지우고 목록을 새로 받는다).
// filterCount 를 주면 오른쪽 안에 깔때기 버튼이 생기고, 누르면 filter 자리의 필터 창이 검색창 바로 아래에 열린다.
// recentScope 를 주면 칸이 비어 있는 채로 초점을 받을 때 최근 검색어(최대 5개, 화면별 localStorage)가 아래에 뜬다.
// 접근성은 combobox + listbox 패턴이다: ↑↓ 로 고르고 Enter 로 검색, Delete 로 하나 지우기, Esc 로 닫기.
interface Props {
  label: string
  placeholder?: string
  maxlength?: number
  /** 있으면 최근 검색어를 이 이름으로 기억한다(예: 'posting', 'community') */
  recentScope?: string
  /** 있으면 필터 버튼을 보인다. 값은 검색어를 뺀 적용 조건 수 */
  filterCount?: number
}

const {
  placeholder = '',
  maxlength = undefined,
  recentScope = undefined,
  filterCount = undefined,
} = defineProps<Props>()
const emit = defineEmits<{ (e: 'search'): void; (e: 'reset'): void }>()
const keyword = defineModel<string>({ default: '' })

const listId = useId()
const recent = useRecentSearches(() => recentScope ?? '')
const isFocused = ref(false)
const isDismissed = ref(false)
const activeIndex = ref(-1)
const isListShown = computed(
  () =>
    recentScope !== undefined &&
    isFocused.value &&
    !isDismissed.value &&
    keyword.value === '' &&
    recent.terms.value.length > 0,
)
const optionId = (index: number) => `${listId}-${index}`

const root = useTemplateRef<HTMLElement>('root')
const filterButton = useTemplateRef<HTMLButtonElement>('filterButton')
const filterId = useId()
const isFilterOpen = ref(false)
function closeFilter() {
  isFilterOpen.value = false
}
function closeFilterAndFocus() {
  closeFilter()
  filterButton.value?.focus()
}
useDismissible(isFilterOpen, root, closeFilter, () => filterButton.value?.focus())
// 달력 보기처럼 필터가 없는 화면으로 바뀌면 닫아 둔다
watch(
  () => filterCount === undefined,
  (isGone) => isGone && closeFilter(),
)

function submit() {
  if (recentScope !== undefined) recent.add(keyword.value)
  isDismissed.value = true
  emit('search')
}

async function choose(term: string) {
  keyword.value = term
  await nextTick() // 부모가 검색어를 읽기 전에 입력값이 반영되게 한다
  submit()
}

function onFocus() {
  if (recentScope === undefined) return
  recent.load()
  isFocused.value = true
  isDismissed.value = false
  closeFilter() // 최근 검색어와 필터 창이 같은 자리에 겹치지 않게
  activeIndex.value = -1
}

function onKeydown(event: KeyboardEvent) {
  // 한글·일본어 조합 중의 Enter·방향키는 글자 확정·후보 선택용이라 목록 조작으로 쓰지 않는다
  if (!isListShown.value || isImeComposing(event)) return
  const count = recent.terms.value.length
  if (isEscape(event)) {
    event.stopPropagation()
    isDismissed.value = true
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % count
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + count) % count
  } else if (event.key === 'Enter' && activeIndex.value >= 0) {
    event.preventDefault()
    void choose(recent.terms.value[activeIndex.value] ?? '')
  } else if (event.key === 'Delete' && activeIndex.value >= 0) {
    event.preventDefault()
    recent.remove(recent.terms.value[activeIndex.value] ?? '')
    activeIndex.value = Math.min(activeIndex.value, recent.terms.value.length - 1)
  }
}
</script>

<template>
  <!-- z-20: 펼친 최근 검색어·필터 창이 아래 카드와 버튼(z-10)보다는 위, 상단바보다는 아래에 놓인다 -->
  <div ref="root" class="relative z-20">
    <form role="search" :aria-label="label" @submit.prevent="submit">
      <BaseInput
        v-model="keyword"
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        :aria-label="label"
        :placeholder="placeholder"
        :maxlength="maxlength"
        :role="recentScope !== undefined ? 'combobox' : undefined"
        :aria-expanded="recentScope !== undefined ? isListShown : undefined"
        :aria-controls="recentScope !== undefined ? listId : undefined"
        :aria-autocomplete="recentScope !== undefined ? 'list' : undefined"
        :aria-activedescendant="isListShown && activeIndex >= 0 ? optionId(activeIndex) : undefined"
        @focus="onFocus"
        @blur="isFocused = false"
        @keydown="onKeydown"
      >
        <template #leading>
          <button
            type="button"
            class="absolute inset-y-0 left-0 flex w-10 cursor-pointer items-center justify-center rounded-md transition-opacity duration-fast ease-out-soft hover:opacity-70"
            aria-label="검색 초기화"
            title="검색어와 필터를 지우고 목록을 새로 불러와요"
            @click="emit('reset')"
          >
            <BrandSymbol class="h-5.5 w-4" />
          </button>
        </template>
        <template v-if="filterCount !== undefined" #trailing>
          <button
            ref="filterButton"
            type="button"
            :class="
              cn(
                'absolute inset-y-0 right-0 flex w-14 cursor-pointer items-center justify-center gap-1 rounded-md transition-colors duration-fast ease-out-soft hover:text-primary-600',
                isFilterOpen || filterCount > 0 ? 'text-primary-600' : 'text-text-muted',
              )
            "
            :aria-label="`필터 (${filterCount})`"
            title="필터"
            :aria-expanded="isFilterOpen"
            :aria-controls="filterId"
            @click="isFilterOpen = !isFilterOpen"
          >
            <BaseIcon name="filter" />
            <span v-if="filterCount > 0" class="text-xs font-semibold tabular-nums">{{
              filterCount
            }}</span>
          </button>
        </template>
      </BaseInput>
    </form>
    <!-- 필터 창: 좁은 화면은 검색창 너비, 넓은 화면은 오른쪽에 붙은 카드. 길면 창 안에서 스크롤한다 -->
    <Transition name="drop">
      <div
        v-if="isFilterOpen && filterCount !== undefined"
        :id="filterId"
        class="absolute top-full right-0 z-header mt-1 max-h-[70dvh] w-full overflow-y-auto overscroll-contain rounded-lg shadow-md sm:w-96"
      >
        <slot name="filter" :close="closeFilterAndFocus" />
      </div>
    </Transition>
    <!-- 목록 안을 누를 때 입력칸이 초점을 잃어 목록이 닫히지 않게 mousedown 의 기본 동작(초점 이동)을 막는다 -->
    <Transition name="drop">
      <div
        v-if="isListShown"
        class="absolute inset-x-0 top-full z-header mt-1 flex flex-col rounded-lg border border-border bg-surface p-1 shadow-md"
        @mousedown.prevent
      >
        <div class="flex items-center justify-between px-2 py-1">
          <span class="text-xs font-semibold text-text-muted">최근 검색어</span>
          <button
            type="button"
            class="rounded-sm text-xs text-text-muted hover:text-text"
            tabindex="-1"
            @click="recent.clear"
          >
            전체 삭제
          </button>
        </div>
        <ul :id="listId" role="listbox" aria-label="최근 검색어">
          <li
            v-for="(term, index) in recent.terms.value"
            :id="optionId(index)"
            :key="term"
            role="option"
            :aria-selected="index === activeIndex"
            :class="
              cn(
                'flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-2 text-sm text-text',
                index === activeIndex ? 'bg-primary-50' : 'hover:bg-neutral-50',
              )
            "
            @click="choose(term)"
          >
            <span class="min-w-0 truncate">{{ term }}</span>
            <button
              type="button"
              class="flex size-6 shrink-0 items-center justify-center rounded-sm text-text-muted hover:bg-neutral-100"
              tabindex="-1"
              :aria-label="`${term} 지우기`"
              @click.stop="recent.remove(term)"
            >
              ×
            </button>
          </li>
        </ul>
      </div>
    </Transition>
  </div>
</template>
