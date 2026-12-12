<script setup lang="ts">
import { useAiQuota } from '@/composables/useAiQuota'
import { cn } from '@/utils/cn'

// 오늘 남은 AI 횟수 한 줄(span 이라 문장 옆에 이어 쓰고, 줄을 따로 쓰려면 class="block" 을 준다). 읽지 못했거나 로그인 전이면 아무것도 그리지 않는다.
// 횟수는 모든 AI 기능이 함께 쓰는 하루 한도(서버가 센다)이고, AI 를 부르지 않고 읽기만 한다.
const { message, isExhausted } = useAiQuota()
</script>

<template>
  <span v-if="message" :class="cn('text-xs', isExhausted ? 'text-danger-ink' : 'text-ink-muted')">
    {{ message }}
  </span>
</template>
