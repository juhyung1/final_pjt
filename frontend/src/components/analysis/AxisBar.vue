<script setup lang="ts">
import { computed } from 'vue'
import BaseValueBar from '@/components/common/BaseValueBar.vue'
import { cn } from '@/utils/cn'

// 두 축(해 본 정도·다시 하고 싶은 정도) 막대 하나: 이름과 %, 막대, 양 끝 글자. 값이 없으면 "미확인"이고 막대는 비어 있다.
// 이미지로 저장하는 카드에도 쓰므로 막대는 기본으로 멈춰 있고, 화면에서만 보일 때 animated 를 준다.
// tone="inverse" 는 남색 카드(직무 희망 카드) 위에서 쓴다. 인쇄할 때는 카드가 흰 바탕이라 원래 색으로 돌아간다.
interface Props {
  axis: 'experience' | 'preference'
  value: number | null
  animated?: boolean
  tone?: 'default' | 'inverse'
  /** 막대 아래 짧은 설명 한 줄("경험 기록 4건에서 확인했어요") */
  note?: string
}

const { axis, value, animated = false, tone = 'default', note = '' } = defineProps<Props>()

const AXES = {
  experience: { label: '해 본 정도', low: '처음이에요', high: '많이 해 봤어요' },
  preference: { label: '다시 하고 싶은 정도', low: '글쎄요', high: '또 하고 싶어요' },
} as const
const info = computed(() => AXES[axis])
const percent = computed(() => Math.min(100, Math.max(0, Math.round(value ?? 0))))
const isInverse = computed(() => tone === 'inverse')
const mutedClass = computed(() =>
  isInverse.value ? 'text-ink-on print:text-ink-muted' : 'text-ink-muted',
)
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <p
      :class="
        cn(
          'flex items-baseline justify-between gap-3 text-sm',
          isInverse ? 'text-white print:text-ink' : 'text-ink',
        )
      "
    >
      <span>{{ info.label }}</span>
      <strong class="font-semibold">{{ value === null ? '미확인' : `${percent}%` }}</strong>
    </p>
    <span
      :class="
        cn(
          'print-exact h-2 overflow-hidden rounded-full',
          isInverse ? 'bg-white/20 print:bg-neutral-100' : 'bg-neutral-100',
        )
      "
      aria-hidden="true"
    >
      <BaseValueBar
        :class="
          cn('print-exact', isInverse ? 'bg-primary-400 print:bg-primary-600' : 'bg-primary-600')
        "
        :percent="percent"
        :still="!animated"
      />
    </span>
    <p :class="cn('flex justify-between gap-3 text-xs', mutedClass)" aria-hidden="true">
      <span>{{ info.low }}</span
      ><span>{{ info.high }}</span>
    </p>
    <p v-if="note" :class="cn('text-xs', mutedClass)">{{ note }}</p>
  </div>
</template>
