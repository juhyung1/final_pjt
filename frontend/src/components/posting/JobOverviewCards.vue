<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseClampText from '@/components/common/BaseClampText.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { hasCareernetContent } from '@/features/posting/jobRoleCards'
import type { JobRole } from '@/types/jobRole'

// S-18 왼쪽 두 카드. "하는 일"(설명 · 핵심 역량 칩 · 예시 작업)과 연한 파랑 바탕의 "커리어넷 설명".
// 커리어넷 설명은 서버가 준 글이 있을 때만 그린다(없으면 빈 카드 대신 카드를 숨긴다).
interface Props {
  role: JobRole
}

defineProps<Props>()

const formatDate = (value: string | null): string => (value ? value.slice(0, 10) : '')
const LABEL = 'text-xs text-text-muted'
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <h2 class="font-heading text-title-lg text-ink">하는 일</h2>
    </template>
    <BaseClampText class="text-sm break-words text-ink" :text="role.description" preserve-lines />
    <div class="flex flex-col gap-2.5">
      <p :class="LABEL">핵심 역량</p>
      <ul v-if="role.coreCompetencies.length" class="flex flex-wrap gap-2">
        <li v-for="c in role.coreCompetencies" :key="c.competencyId" class="max-w-full min-w-0">
          <BaseChip>{{ c.name }}</BaseChip>
        </li>
      </ul>
      <p v-else class="text-sm text-text-muted">등록된 핵심 역량이 없어요.</p>
    </div>
    <div class="flex flex-col gap-2.5">
      <p :class="LABEL">예시 작업</p>
      <ul v-if="role.exampleTasks.length" class="flex flex-col gap-3 text-sm text-ink">
        <li v-for="task in role.exampleTasks" :key="task">· {{ task }}</li>
      </ul>
      <p v-else class="text-sm text-text-muted">등록된 예시 작업이 없어요.</p>
    </div>
  </BaseCard>

  <section
    v-if="hasCareernetContent(role.careernet)"
    class="flex flex-col gap-2 rounded-lg border border-line-card bg-surface-soft p-6"
  >
    <h2 class="font-heading text-title-lg text-ink">커리어넷 설명</h2>
    <template v-if="role.careernet">
      <p v-if="role.careernet.jobName" class="text-sm font-semibold text-ink">
        커리어넷 직업명: {{ role.careernet.jobName }}
      </p>
      <BaseClampText
        class="text-sm break-words text-ink-soft"
        :text="role.careernet.summary"
        preserve-lines
      />
      <p v-if="role.careernet.syncedAt" class="text-xs text-text-muted">
        {{ formatDate(role.careernet.syncedAt) }}에 가져왔어요.
      </p>
    </template>
  </section>
</template>
