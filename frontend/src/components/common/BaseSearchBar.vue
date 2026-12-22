<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { useRecentSearches } from '@/composables/useRecentSearches'
import { isEscape, isImeComposing } from '@/utils/keyboard'
import { cn } from '@/utils/cn'
import BaseButton from './BaseButton.vue'
import BaseInput from './BaseInput.vue'

// Figma "검색" 줄: 입력칸 하나 + 오른쪽 "검색" 버튼(간격 8). 눈에 보이는 라벨 없이 placeholder 만 있어서
// 스크린 리더용 이름은 label 로 따로 받아 aria-label 에 붙인다. 입력칸 높이에 맞춰 버튼이 늘어난다.
// recentScope 를 주면 칸이 비어 있는 채로 초점을 받을 때 최근 검색어(최대 5개, 화면별 localStorage)가 아래에 뜬다.
// 접근성은 combobox + listbox 패턴이다: ↑↓ 로 고르고 Enter 로 검색, Delete 로 하나 지우기, Esc 로 닫기.
interface Props {
  label: string
  placeholder?: string
  buttonLabel?: string
  maxlength?: number
  /** 있으면 최근 검색어를 이 이름으로 기억한다(예: 'posting', 'community') */
  recentScope?: string
}

const {
  placeholder = '',
  buttonLabel = '검색',
  maxlength = undefined,
  recentScope = undefined,
} = defineProps<Props>()
const emit = defineEmits<{ (e: 'search'): void }>()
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
  <!-- z-10: 펼친 최근 검색어 목록이 아래 카드보다는 위, 상단바보다는 아래에 놓인다 -->
  <div class="relative z-10">
    <form
      class="flex items-stretch gap-2"
      role="search"
      :aria-label="label"
      @submit.prevent="submit"
    >
      <div class="min-w-0 flex-1">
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
          :aria-activedescendant="
            isListShown && activeIndex >= 0 ? optionId(activeIndex) : undefined
          "
          @focus="onFocus"
          @blur="isFocused = false"
          @keydown="onKeydown"
        />
      </div>
      <BaseButton type="submit">{{ buttonLabel }}</BaseButton>
    </form>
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
