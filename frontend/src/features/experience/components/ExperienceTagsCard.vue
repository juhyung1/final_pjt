<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import type { CompetencyTag } from '@/types/experience'
import CompetencyLevelBar from './CompetencyLevelBar.vue'

// S-08 역량 카드: 역량마다 이름과 참여 수준 막대(2칸), 옆에 작은 글씨.
interface Props {
  tags: CompetencyTag[]
}

defineProps<Props>()
</script>

<template>
  <BaseCard padding="md">
    <template #header>
      <h2 class="font-heading text-title-sm text-ink">역량</h2>
    </template>
    <ul v-if="tags.length" class="flex flex-col gap-3.5">
      <li v-for="tag in tags" :key="tag.competencyId" class="flex flex-col gap-1.5">
        <span class="text-sm font-semibold wrap-anywhere text-ink">{{ tag.name }}</span>
        <CompetencyLevelBar :level="tag.level" />
      </li>
    </ul>
    <p v-else class="text-sm text-ink-muted">역량 태그가 아직 없어요.</p>
  </BaseCard>
</template>
