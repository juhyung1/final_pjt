<script setup lang="ts">
import { levelLabel } from '@/api/experiences'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompetencyMark, CompetencyTag } from '@/types/experience'

// 역량 태그 칩 목록. 칩 하나는 "역량 이름 · 수준"이고, nameOnly 를 주면 이름만 보인다(경험 목록).
// marks 를 주면 직무별 색으로 칠하고 마우스를 올리면 직무 이름이 보인다. 직무를 모르는 역량은 회색이다.
interface Props {
  tags?: CompetencyTag[]
  nameOnly?: boolean
  marks?: ReadonlyMap<number, CompetencyMark>
}

const { tags = [], nameOnly = false, marks = undefined } = defineProps<Props>()

const toneOf = (id: number) => (marks?.size ? (marks.get(id)?.tone ?? 'idle') : 'primary')
</script>

<template>
  <ul v-if="tags.length" class="flex flex-wrap gap-1.5" aria-label="역량 태그">
    <li v-for="tag in tags" :key="tag.competencyId" class="max-w-full min-w-0">
      <BaseChip :tone="toneOf(tag.competencyId)" :title="marks?.get(tag.competencyId)?.label">{{
        tag.level && !nameOnly ? `${tag.name} · ${levelLabel(tag.level)}` : tag.name
      }}</BaseChip>
    </li>
  </ul>
</template>
