<script setup lang="ts">
import { cn } from '@/utils/cn'

// 단계 표시줄 "01 한 일 · 02 역량 · 03 체크아웃". 누르는 곳이 아니라 어디쯤인지만 보여 준다(회원가입·경험 작성).
interface Props {
  label: string
  steps: readonly { step: number; label: string }[]
  current: number
}

const { current } = defineProps<Props>()
</script>

<template>
  <ol :aria-label="label" class="grid auto-cols-fr grid-flow-col gap-2">
    <li
      v-for="item in steps"
      :key="item.step"
      :aria-current="item.step === current ? 'step' : undefined"
      :class="
        cn(
          'flex flex-col gap-0.5 border-t-2 pt-2 text-xs transition-colors duration-fast ease-out-soft',
          item.step <= current ? 'border-primary-600' : 'border-line',
          item.step === current ? 'font-semibold text-primary-600' : 'text-ink-soft',
        )
      "
    >
      <span aria-hidden="true">0{{ item.step }}</span>
      <span>{{ item.label }}<span v-if="item.step < current" class="sr-only"> 완료</span></span>
    </li>
  </ol>
</template>
