<script setup lang="ts">
import { computed } from 'vue'
import { careerLabel } from '@/api/postings'
import type { Posting } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// S-20 공고 머리: 회사 · 제목 · 직무 링크 · 경력 · 마감일과 D-n.
interface Props {
  posting: Posting
}

const { posting } = defineProps<Props>()

const expiresText = computed(() => {
  const date = posting.expiresAt
  return typeof date === 'string' ? `마감일 ${date.slice(0, 10)}` : '마감일 없음 (상시 채용)'
})
</script>

<template>
  <header class="flex flex-col gap-1">
    <p class="text-body-sm font-semibold text-ink-soft">{{ posting.company }}</p>
    <h1 class="font-heading text-title-md font-bold break-words text-ink">{{ posting.title }}</h1>
    <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-ink-soft">
      <RouterLink
        v-if="posting.jobRoleId"
        class="text-primary"
        :to="{ name: 'JobDetail', params: { id: posting.jobRoleId } }"
      >
        {{ posting.jobRoleName || '직무 보기' }}
      </RouterLink>
      <span>{{ careerLabel(posting.careerCondition) }}</span>
      <span>{{ expiresText }}</span>
      <DeadlineBadge :end-date="posting.expiresAt" :expired="posting.expired" />
    </p>
  </header>
</template>
