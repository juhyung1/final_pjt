<script setup lang="ts">
import { computed } from 'vue'
import { quadrantOf } from '@/api/analyses'
import BaseChip from '@/components/common/BaseChip.vue'
import { chipToneOf } from '@/utils/analysisTone'

// 4분면 이름 배지. quadrant 가 없으면 "보류"로 보여 준다.
interface Props {
  quadrant?: string | null
}

const { quadrant = null } = defineProps<Props>()

const view = computed(() => quadrantOf(quadrant) ?? { label: '근거 부족', tone: 'neutral' as const })
</script>

<template>
  <BaseChip :tone="chipToneOf(view.tone)">{{ view.label }}</BaseChip>
</template>
