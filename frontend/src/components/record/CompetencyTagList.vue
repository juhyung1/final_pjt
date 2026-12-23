<script setup lang="ts">
import { levelLabel } from '@/api/experiences'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompetencyTag } from '@/types/experience'

// 역량 태그 칩 목록. 칩 하나는 "역량 이름 · 수준"이고, nameOnly 를 주면 이름만 보인다(경험 목록).
interface Props {
  tags?: CompetencyTag[]
  nameOnly?: boolean
}

const { tags = [], nameOnly = false } = defineProps<Props>()
</script>

<template>
  <ul v-if="tags.length" class="flex flex-wrap gap-1.5" aria-label="역량 태그">
    <li v-for="tag in tags" :key="tag.competencyId" class="max-w-full min-w-0">
      <BaseChip>{{
        tag.level && !nameOnly ? `${tag.name} · ${levelLabel(tag.level)}` : tag.name
      }}</BaseChip>
    </li>
  </ul>
</template>
