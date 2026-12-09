<script setup lang="ts">
import { ref } from 'vue'
import { cn } from '@/utils/cn'
import { useStuckSentinel } from '@/composables/useStuckSentinel'

// 긴 목록 위의 검색·필터 줄. 스크롤하면 상단바 바로 아래에 붙고, 붙은 동안만 흰 바탕과 아래 선이 서서히 나타난다.
// 막대 자신(sticky)이 위 1px 에 감시 요소를 품고 있고, IntersectionObserver 가 그 요소를 봐서 스크롤 이벤트를 듣지 않는다.
// 막대는 부모 상자 안에서만 붙으므로 부모(목록 화면 전체)에 바로 두어야 한다. 상단바 높이는 main.css 의 top-header 를 쓴다.
const bar = ref<HTMLElement | null>(null)
const { sentinel, isStuck } = useStuckSentinel(() =>
  bar.value ? parseFloat(getComputedStyle(bar.value).top) || 0 : 0,
)
</script>

<template>
  <div
    ref="bar"
    :class="
      cn(
        'sticky top-header z-10 -my-2 border-b py-2 transition-colors duration-base ease-out-soft',
        isStuck ? 'border-border bg-surface' : 'border-transparent bg-transparent',
      )
    "
  >
    <div
      ref="sentinel"
      class="pointer-events-none absolute inset-x-0 -top-px h-px"
      aria-hidden="true"
    />
    <slot />
  </div>
</template>
