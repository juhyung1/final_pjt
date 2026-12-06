<script setup lang="ts">
import { levelChoiceLabel } from '@/api/experiences'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompetencyTag } from '@/types/experience'

// S-08 역량 태그 카드: 태그마다 이름 칩과 수준 칩(1 도움 받아는 회색, 2 독립은 초록).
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
      <li v-for="tag in tags" :key="tag.competencyId" class="flex items-center gap-2.5">
        <BaseChip>{{ tag.name }}</BaseChip>
        <span class="ml-auto text-label text-ink-muted">수준</span>
        <BaseChip :tone="tag.level === 2 ? 'success' : 'neutral'">{{
          levelChoiceLabel(tag.level)
        }}</BaseChip>
      </li>
    </ul>
    <p v-else class="text-sm text-ink-muted">붙은 역량 태그가 없어요.</p>
  </BaseCard>
</template>
