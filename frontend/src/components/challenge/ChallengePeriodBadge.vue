<script setup lang="ts">
import { computed } from 'vue'
import { periodLabel } from '@/api/challenges'
import BaseChip from '@/components/common/BaseChip.vue'

// 기간 상태 배지(진행 중·시작 전·끝남). 서버가 계산한 period 값을 그대로 쓴다. 색과 함께 글자도 보여 준다.
interface Props {
  period: string
}

const { period } = defineProps<Props>()

const tone = computed(() =>
  period === 'ONGOING' ? 'primary' : period === 'UPCOMING' ? 'notice' : 'neutral',
)
</script>

<template>
  <BaseChip :tone="tone">{{ periodLabel(period) }}</BaseChip>
</template>
