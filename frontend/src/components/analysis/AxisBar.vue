<script setup lang="ts">
import { computed } from 'vue'
import BaseValueBar from '@/components/common/BaseValueBar.vue'

// 두 축(해 본 정도·다시 하고 싶은 정도) 막대 하나: 이름과 %, 막대, 양 끝 글자. 값이 없으면 "미확인"이고 막대는 비어 있다.
// 이미지로 저장하는 카드에도 쓰므로 막대는 기본으로 멈춰 있고, 화면에서만 보일 때 animated 를 준다.
interface Props {
  axis: 'experience' | 'preference'
  value: number | null
  animated?: boolean
}

const { axis, value, animated = false } = defineProps<Props>()

const AXES = {
  experience: { label: '해 본 정도', low: '처음이에요', high: '많이 해 봤어요' },
  preference: { label: '다시 하고 싶은 정도', low: '글쎄요', high: '또 하고 싶어요' },
} as const
const info = computed(() => AXES[axis])
const percent = computed(() => Math.min(100, Math.max(0, Math.round(value ?? 0))))
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <p class="flex items-baseline justify-between gap-3 text-sm text-ink">
      <span>{{ info.label }}</span>
      <strong class="font-semibold">{{ value === null ? '미확인' : `${percent}%` }}</strong>
    </p>
    <span class="h-2 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
      <BaseValueBar class="bg-primary-600" :percent="percent" :still="!animated" />
    </span>
    <p class="flex justify-between gap-3 text-xs text-ink-muted" aria-hidden="true">
      <span>{{ info.low }}</span
      ><span>{{ info.high }}</span>
    </p>
  </div>
</template>
