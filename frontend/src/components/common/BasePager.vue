<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// Figma "페이지" 줄: ‹ 1 2 3 › . 칸은 가로·세로 32 이상(모바일은 세로 44·가로 40: 칸 7개가 360 폭에 들어가야 한다), 모서리 8, 테두리 line, 현재 쪽은 primary-600 배경에 흰 굵은 글자.
// page 는 0 부터 시작한다. 쪽이 많으면 현재 쪽 앞뒤 2개만 보인다.
interface Props {
  page: number
  totalPages: number
}

const { page, totalPages } = defineProps<Props>()
defineEmits<{ (e: 'change', page: number): void }>()

const pages = computed(() => {
  const first = Math.max(0, Math.min(page - 2, totalPages - 5))
  const last = Math.min(totalPages - 1, first + 4)
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
})

const CELL =
  'inline-flex min-h-8 min-w-8 items-center max-md:min-h-11 max-md:min-w-10 justify-center rounded-md border border-line bg-surface px-3 py-1.5 text-label text-ink-soft disabled:opacity-40'
</script>

<template>
  <nav class="flex items-center justify-center gap-1.5" aria-label="페이지 이동">
    <button
      type="button"
      :class="CELL"
      :disabled="page <= 0"
      aria-label="이전 쪽"
      @click="$emit('change', page - 1)"
    >
      ‹
    </button>
    <button
      v-for="n in pages"
      :key="n"
      type="button"
      :class="cn(CELL, n === page && 'border-primary-600 bg-primary-600 font-bold text-white')"
      :aria-current="n === page ? 'page' : undefined"
      @click="$emit('change', n)"
    >
      {{ n + 1 }}
    </button>
    <button
      type="button"
      :class="CELL"
      :disabled="page + 1 >= totalPages"
      aria-label="다음 쪽"
      @click="$emit('change', page + 1)"
    >
      ›
    </button>
  </nav>
</template>
