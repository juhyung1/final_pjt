<script setup lang="ts">
import BaseSteps from '@/components/common/BaseSteps.vue'
import { SIGNUP_STEPS, type SignupStep } from '../signupSteps'

// 가입 단계 표시줄 "01 이메일 · 02 계정 · 03 약관 · 04 내 상황(선택)".
interface Props {
  current: SignupStep
}

defineProps<Props>()
</script>

<template>
  <BaseSteps label="가입 단계" :steps="SIGNUP_STEPS" :current="current" />
</template>
