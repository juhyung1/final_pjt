<script setup lang="ts">
import { typeLabel } from '@/api/experiences'
import BaseChip from '@/components/common/BaseChip.vue'
import type { ExperienceType } from '@/types/experience'

interface Props {
  type: ExperienceType
}

defineProps<Props>()
</script>

<template>
  <BaseChip tone="neutral">{{ typeLabel(type) }}</BaseChip>
</template>
