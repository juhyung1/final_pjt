<script setup lang="ts">
import { typeLabel } from '@/api/experiences'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import type { CompetencyMark, Experience } from '@/types/experience'

// 경험 한 줄의 오른쪽: "프로젝트 | 역량 칩". 경험 목록과 진행 기록의 고른 날 목록이 같이 쓴다.
// 부모가 flex-wrap 이면 자리가 모자랄 때 제목 아래로 내려가고, 칩이 많으면 이 안에서 줄을 바꾼다.
interface Props {
  item: Experience
  /** 역량 id → 직무별 색 */
  marks?: ReadonlyMap<number, CompetencyMark>
}

const { item, marks = undefined } = defineProps<Props>()
</script>

<template>
  <div class="flex max-w-full min-w-0 items-center gap-2.5">
    <span v-if="item.type" class="shrink-0 text-label text-ink-soft">{{
      typeLabel(item.type)
    }}</span>
    <template v-if="item.competencies.length">
      <span v-if="item.type" class="h-3 w-px shrink-0 bg-line" aria-hidden="true" />
      <CompetencyTagList class="min-w-0" :tags="item.competencies" name-only :marks="marks" />
    </template>
  </div>
</template>
