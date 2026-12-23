<script setup lang="ts">
import { computed } from 'vue'
import { monthTitle } from '@/utils/calendar'
import { cn } from '@/utils/cn'

// 달력 머리글 "‹ 2026년 12월 ›". 제목 양옆에 테두리·바탕 없는 화살표를 둔다. 월간 달력과 챌린지 기록 달력이 같이 쓴다.
// 갈 수 없는 쪽은 disabled 대신 aria-disabled 로 둬 초점이 빠지지 않게 한다.
interface Props {
  month: string // 'YYYY-MM'
  /** 'YYYY-MM'. 이보다 앞 달로는 가지 않는다 */
  minMonth?: string
  /** 'YYYY-MM'. 이보다 뒤 달로는 가지 않는다 */
  maxMonth?: string
  compact?: boolean
  /** 제목 단계. 제목(h2)이 있는 카드 안에 두면 h3 */
  heading?: 'h2' | 'h3'
}

const {
  month,
  minMonth = '',
  maxMonth = '',
  compact = false,
  heading = 'h2',
} = defineProps<Props>()
const emit = defineEmits<{ (e: 'move', delta: number): void }>()

const hasPrevious = computed(() => month > minMonth)
const hasNext = computed(() => !maxMonth || month < maxMonth)
function move(delta: number) {
  if (delta < 0 ? hasPrevious.value : hasNext.value) emit('move', delta)
}
const ARROW =
  'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-2xl leading-none text-text-muted transition-colors duration-fast ease-out-soft hover:text-primary-600 aria-disabled:cursor-default aria-disabled:opacity-30 aria-disabled:hover:text-text-muted'
</script>

<template>
  <!-- 제목 칸 너비를 고정해 "1월"과 "12월"에서 화살표 자리가 같다 -->
  <header class="flex items-center justify-center gap-1">
    <button
      type="button"
      :class="ARROW"
      aria-label="이전 달"
      :aria-disabled="!hasPrevious || undefined"
      @click="move(-1)"
    >
      <span aria-hidden="true">‹</span>
    </button>
    <component
      :is="heading"
      :class="
        cn('text-center font-heading text-text', compact ? 'w-28 text-title-sm' : 'w-36 text-xl')
      "
    >
      {{ monthTitle(month) }}
    </component>
    <button
      type="button"
      :class="ARROW"
      aria-label="다음 달"
      :aria-disabled="!hasNext || undefined"
      @click="move(1)"
    >
      <span aria-hidden="true">›</span>
    </button>
  </header>
</template>
