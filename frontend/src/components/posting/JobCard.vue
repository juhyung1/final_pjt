<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { JobRole } from '@/types/jobRole'

// S-17 직무 카드: 이름 · 요약 · 핵심 역량 칩(3개까지) · 공고 보기. 카드 어디를 눌러도 상세로 가고, "공고 보기"만 따로 눌린다.
interface Props {
  job: JobRole
}

defineProps<Props>()

const MAX_CHIPS = 3
</script>

<template>
  <BaseCard
    as="article"
    class="relative h-full has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
  >
    <h2 class="font-heading text-title-sm font-semibold text-ink">
      <RouterLink
        class="text-ink no-underline after:absolute after:inset-0 focus-visible:outline-none"
        :to="{ name: 'JobDetail', params: { id: job.id } }"
      >
        {{ job.name }}
      </RouterLink>
    </h2>
    <p class="text-body-sm text-ink-soft">{{ job.summary || job.description }}</p>
    <ul v-if="job.coreCompetencies.length" class="flex flex-wrap gap-2" aria-label="핵심 역량">
      <li v-for="c in job.coreCompetencies.slice(0, MAX_CHIPS)" :key="c.competencyId">
        <BaseChip>{{ c.name }}</BaseChip>
      </li>
      <li v-if="job.coreCompetencies.length > MAX_CHIPS">
        <BaseChip tone="neutral">+{{ job.coreCompetencies.length - MAX_CHIPS }}</BaseChip>
      </li>
    </ul>
    <!-- 카드 전체 링크 위에 올려서 따로 눌리게 한다. -->
    <RouterLink
      class="relative mt-auto self-start text-body-sm text-primary"
      :to="{ name: 'PostingList', query: { jobRoleId: String(job.id) } }"
    >
      공고 보기
    </RouterLink>
  </BaseCard>
</template>
