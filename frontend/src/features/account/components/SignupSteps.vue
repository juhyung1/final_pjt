<script setup lang="ts">
import { cn } from '@/utils/cn'
import { SIGNUP_STEPS, type SignupStep } from '../signupSteps'

// 가입 단계 표시줄 "01 이메일 · 02 계정 · 03 약관 · 04 내 상황(선택)". 누르는 곳이 아니라 어디쯤인지만 보여 준다.
interface Props {
  current: SignupStep
}

const { current } = defineProps<Props>()
</script>

<template>
  <ol aria-label="가입 단계" class="grid grid-cols-4 gap-2">
    <li
      v-for="{ step, label } in SIGNUP_STEPS"
      :key="step"
      :aria-current="step === current ? 'step' : undefined"
      :class="
        cn(
          'flex flex-col gap-0.5 border-t-2 pt-2 text-xs transition-colors duration-fast ease-out-soft',
          step <= current ? 'border-primary-600' : 'border-line',
          step === current ? 'font-semibold text-primary-600' : 'text-ink-soft',
        )
      "
    >
      <span aria-hidden="true">0{{ step }}</span>
      <span>{{ label }}<span v-if="step < current" class="sr-only"> 완료</span></span>
    </li>
  </ol>
</template>
