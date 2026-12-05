<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { JobRole } from '@/types/jobRole'

// S-18 직무 설명 카드 넷: 하는 일 · 핵심 역량 · 예시 작업 · 커리어넷 설명.
interface Props {
  role: JobRole
}

defineProps<Props>()

const formatDate = (value: string | null): string => (value ? value.slice(0, 10) : '')
</script>

<template>
  <BaseCard title="하는 일">
    <p class="break-words whitespace-pre-line text-ink">{{ role.description }}</p>
  </BaseCard>

  <BaseCard title="핵심 역량">
    <ul v-if="role.coreCompetencies.length" class="flex flex-wrap gap-2">
      <li v-for="c in role.coreCompetencies" :key="c.competencyId">
        <BaseChip>{{ c.name }}</BaseChip>
      </li>
    </ul>
    <p v-else class="text-ink-muted">등록된 핵심 역량이 없어요.</p>
  </BaseCard>

  <BaseCard title="예시 작업">
    <ul v-if="role.exampleTasks.length" class="flex list-disc flex-col gap-2 pl-5 text-ink">
      <li v-for="task in role.exampleTasks" :key="task">{{ task }}</li>
    </ul>
    <p v-else class="text-ink-muted">등록된 예시 작업이 없어요.</p>
  </BaseCard>

  <BaseCard title="커리어넷 설명">
    <template v-if="role.careernet">
      <p v-if="role.careernet.jobName" class="font-semibold text-ink">
        커리어넷 직업명: {{ role.careernet.jobName }}
      </p>
      <p class="break-words whitespace-pre-line text-ink">{{ role.careernet.summary }}</p>
      <p v-if="role.careernet.syncedAt" class="text-body-sm text-ink-muted">
        {{ formatDate(role.careernet.syncedAt) }}에 가져왔어요.
      </p>
    </template>
    <p v-else class="text-ink-muted">커리어넷 설명이 아직 없어요.</p>
  </BaseCard>
</template>
