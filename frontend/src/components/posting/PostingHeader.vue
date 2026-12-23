<script setup lang="ts">
import { computed } from 'vue'
import { careerLabel } from '@/api/postings'
import { viewTransitionName } from '@/composables/useViewTransition'
import type { Posting } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// S-20 공고 머리(간격 6): 회사(14) · 제목(두 줄 안에 들어가게 title-lg) · "직무 · 경력 · 12월 21일 마감" + D-n 칩.
interface Props {
  posting: Posting
}

const { posting } = defineProps<Props>()

// 목록 카드 제목과 이어지는 화면 전환 이름(composables/useViewTransition.ts)
const vtName = computed(() => viewTransitionName('posting', posting.id))

const expiresText = computed(() => {
  const date = posting.expiresAt
  if (typeof date !== 'string') return '마감일 없음 (상시 채용)'
  const [, month, day] = date.slice(0, 10).split('-')
  return `${Number(month)}월 ${Number(day)}일 마감`
})
</script>

<template>
  <header class="flex flex-col gap-1.5 wrap-anywhere">
    <p class="text-sm font-semibold text-text-muted">{{ posting.company }}</p>
    <h1
      class="font-heading text-title-lg text-ink"
      :style="{ viewTransitionName: vtName }"
      :data-vt-name="vtName"
    >
      {{ posting.title }}
    </h1>
    <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-muted">
      <RouterLink
        v-if="posting.jobRoleId"
        class="text-text-muted"
        :to="{ name: 'JobDetail', params: { id: posting.jobRoleId } }"
      >
        {{ posting.jobRoleName || '직무 보기' }}
      </RouterLink>
      <template v-if="careerLabel(posting.careerCondition)">
        <span aria-hidden="true">·</span>
        <span>{{ careerLabel(posting.careerCondition) }}</span>
      </template>
      <span aria-hidden="true">·</span>
      <span>{{ expiresText }}</span>
      <DeadlineBadge :end-date="posting.expiresAt" :expired="posting.expired" />
    </p>
  </header>
</template>
