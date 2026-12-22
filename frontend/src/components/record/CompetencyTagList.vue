<script setup lang="ts">
import { levelLabel } from '@/api/experiences'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompetencyTag } from '@/types/experience'

// 역량 태그 칩 목록. 칩 하나는 "역량 이름 · 수준" (Figma S-06 목록 카드).
interface Props {
  tags?: CompetencyTag[]
}

const { tags = [] } = defineProps<Props>()
</script>

<template>
  <ul v-if="tags.length" class="flex flex-wrap gap-1.5" aria-label="역량 태그">
    <li v-for="tag in tags" :key="tag.competencyId" class="max-w-full min-w-0">
      <BaseChip>{{ tag.level ? `${tag.name} · ${levelLabel(tag.level)}` : tag.name }}</BaseChip>
    </li>
  </ul>
</template>
