<script setup lang="ts">
import { computed, ref } from 'vue'
import { cn } from '@/utils/cn'
import { scrollBehaviorValue } from '@/utils/motion'
import { pagerBlock } from '@/utils/pagerBlocks'

// Figma "페이지" 줄: ‹ 1 2 3 › . 칸은 가로·세로 32 이상(모바일은 세로 44·가로 40: 칸 7개가 360 폭에 들어가야 한다), 모서리 8, 테두리 line, 현재 쪽은 primary-600 배경에 흰 굵은 글자.
// page 는 0 부터 시작한다. 쪽이 많으면 현재 쪽 앞뒤 2개만 보인다.
// blockSize 를 주면 쪽 번호를 그 개수씩 묶어 보이고(1~5, 6~10), ‹ › 는 이전·다음 묶음의 첫 쪽으로 옮긴다. 0 을 주면 위 동작(앞뒤 2개)이다.
// 12/21 사용자 결정: 채용 공고뿐 아니라 모든 목록에서 5개씩 묶는다(기본값 5).
// 12/22 사용자 결정: ‹ › 는 늘 보인다. 묶음이 하나뿐이면(쪽이 blockSize 이하) 한 쪽씩 옮기고, 갈 곳이 없으면 눌리지 않는다.
// 12/23 사용자 결정: 한 쪽뿐이면 줄 전체를 그리지 않는다. 10쪽이 넘으면 양 끝에 « 첫 페이지 · » 마지막 페이지를 붙인다(모바일은 칸 9개가 360 폭에 들어가게 칸과 간격을 줄인다).
interface Props {
  page: number
  totalPages: number
  blockSize?: number
}

const { page, totalPages, blockSize = 5 } = defineProps<Props>()
const emit = defineEmits<{ (e: 'change', page: number): void }>()

// 쪽을 바꾸면 목록 맨 위가 보이게 스크롤한다. 목록과 이 줄이 같은 부모 상자 안에 있으므로 부모의 윗부분이 목록 맨 위다.
// 이미 보이는 위치(상단바 아래)면 움직이지 않고, 상단바(sticky)에 가리지 않게 높이만큼 비킨다. 움직임 줄이기 설정이면 바로 이동한다.
const root = ref<HTMLElement | null>(null)
function change(next: number) {
  emit('change', next)
  const target = root.value?.parentElement
  if (!target) return
  const header = document.querySelector('header')
  const offset = (header?.getBoundingClientRect().height ?? 0) + 8
  const top = target.getBoundingClientRect().top
  if (top >= offset) return
  window.scrollTo({ top: window.scrollY + top - offset, behavior: scrollBehaviorValue() })
}

const block = computed(() => (blockSize ? pagerBlock(page, totalPages, blockSize) : null))
const prevTarget = computed(() => (block.value ? block.value.prev : page > 0 ? page - 1 : null))
const nextTarget = computed(() =>
  block.value ? block.value.next : page + 1 < totalPages ? page + 1 : null,
)
const step = computed(() => (blockSize && totalPages > blockSize ? `${blockSize}페이지` : '페이지'))

const pages = computed(() => {
  if (block.value) return block.value.pages
  const first = Math.max(0, Math.min(page - 2, totalPages - 5))
  const last = Math.min(totalPages - 1, first + 4)
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
})

const EDGE_MIN_PAGES = 10
const hasEdges = computed(() => totalPages > EDGE_MIN_PAGES)

const CELL =
  'inline-flex min-h-8 min-w-8 items-center max-md:min-h-11 max-md:min-w-10 justify-center rounded-md border border-line bg-surface px-3 py-1.5 text-label text-ink-soft disabled:opacity-40'
const cell = computed(() => cn(CELL, hasEdges.value && 'max-md:min-w-8 max-md:px-0.5'))
</script>

<template>
  <nav
    v-if="totalPages > 1"
    ref="root"
    :class="cn('flex items-center justify-center gap-1.5', hasEdges && 'max-md:gap-0.5')"
    aria-label="페이지 이동"
  >
    <button
      v-if="hasEdges"
      type="button"
      :class="cell"
      :disabled="page <= 0"
      aria-label="첫 페이지"
      @click="change(0)"
    >
      «
    </button>
    <button
      type="button"
      :class="cell"
      :disabled="prevTarget === null"
      :aria-label="`이전 ${step}`"
      @click="prevTarget !== null && change(prevTarget)"
    >
      ‹
    </button>
    <button
      v-for="n in pages"
      :key="n"
      type="button"
      :class="cn(cell, n === page && 'border-primary-600 bg-primary-600 font-bold text-white')"
      :aria-current="n === page ? 'page' : undefined"
      @click="change(n)"
    >
      {{ n + 1 }}
    </button>
    <button
      type="button"
      :class="cell"
      :disabled="nextTarget === null"
      :aria-label="`다음 ${step}`"
      @click="nextTarget !== null && change(nextTarget)"
    >
      ›
    </button>
    <button
      v-if="hasEdges"
      type="button"
      :class="cell"
      :disabled="page >= totalPages - 1"
      aria-label="마지막 페이지"
      @click="change(totalPages - 1)"
    >
      »
    </button>
  </nav>
</template>
