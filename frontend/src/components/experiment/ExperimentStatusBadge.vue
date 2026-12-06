<script setup lang="ts">
import { computed } from 'vue'
import { statusInfo } from '@/api/experiments'
import BaseChip from '@/components/common/BaseChip.vue'
import { chipToneOf } from '@/utils/analysisTone'

// 실험 상태 배지(계획·진행 중·완료·중단). 색만으로 구분하지 않고 글자도 함께 보여 준다.
interface Props {
  status: string
}

const { status } = defineProps<Props>()

const info = computed(() => statusInfo(status))
</script>

<template>
  <BaseChip :tone="chipToneOf(info.tone)">{{ info.label }}</BaseChip>
</template>
