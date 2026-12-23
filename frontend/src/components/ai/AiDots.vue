<script setup lang="ts">
import { cn } from '@/utils/cn'

// AI 를 기다리는 동안의 점 그림(목업 v2 progress.html): 흩어진 점이 동그라미 모양으로 모였다가 다시 흩어진다.
// 얼마나 끝났는지를 뜻하지 않는 장식이라 낭독기에는 숨긴다. 움직임 줄이기 설정이면 모인 모양 그대로 멈춘다(motion-safe).
const RINGS = [
  { count: 6, radius: 7 },
  { count: 12, radius: 15 },
  { count: 18, radius: 23 },
]
const CENTER = 32

// 흩어진 자리는 난수 대신 순번으로 정해 그릴 때마다 같다.
const dots = RINGS.flatMap(({ count, radius }, ring) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * 2 * Math.PI
    const drift = angle + 1.2 + ((i * 7) % 5) * 0.4
    const distance = 8 + ((i * 5 + ring * 3) % 7) * 2
    return {
      key: `${ring}-${i}`,
      cx: CENTER + Math.cos(angle) * radius,
      cy: CENTER + Math.sin(angle) * radius,
      isAccent: (i + ring) % 6 === 0,
      style: {
        '--dot-x': `${(Math.cos(drift) * distance).toFixed(1)}px`,
        '--dot-y': `${(Math.sin(drift) * distance).toFixed(1)}px`,
      },
    }
  }),
)
</script>

<template>
  <svg viewBox="0 0 64 64" class="size-14 shrink-0" aria-hidden="true" data-ai-dots>
    <circle
      v-for="dot in dots"
      :key="dot.key"
      :cx="dot.cx"
      :cy="dot.cy"
      :r="1.3"
      :style="dot.style"
      :class="cn('motion-safe:animate-dot-gather', dot.isAccent ? 'fill-primary-600' : 'fill-ink')"
    />
  </svg>
</template>
