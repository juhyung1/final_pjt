<script setup lang="ts">
import { levelChoiceLabel } from '@/api/experiences'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompetencyTag } from '@/types/experience'

// S-08 역량 태그 카드: 태그마다 이름 칩과 수준 칩(1 · 도움을 받아 했어요는 회색, 2 · 혼자 했어요는 초록).
interface Props {
  tags: CompetencyTag[]
}

defineProps<Props>()
</script>

<template>
  <BaseCard gap="tight">
    <template #header>
      <h2 class="font-heading text-title-sm text-ink">역량 태그</h2>
    </template>
    <ul v-if="tags.length" class="flex flex-col gap-2.5">
      <!-- 역량 이름이 길면 참여 수준이 아랫줄로 내려간다 -->
      <li v-for="tag in tags" :key="tag.competencyId" class="flex flex-wrap items-center gap-2.5">
        <BaseChip class="min-w-0">{{ tag.name }}</BaseChip>
        <span class="ml-auto flex items-center gap-2.5">
          <span class="text-label text-ink-muted">참여 수준</span>
          <BaseChip :tone="tag.level === 2 ? 'success' : 'neutral'">{{
            levelChoiceLabel(tag.level)
          }}</BaseChip>
        </span>
      </li>
    </ul>
    <p v-else class="text-sm text-ink-muted">역량 태그가 아직 없어요.</p>
  </BaseCard>
</template>
