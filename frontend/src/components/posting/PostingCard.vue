<script setup lang="ts">
import { computed } from 'vue'
import { careerLabel } from '@/api/postings'
import BaseCard from '@/components/common/BaseCard.vue'
import type { Posting } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// S-19 등록 공고 카드: 회사 · 제목 · 직무 · 마감(D-n) · 요구 역량 일부. 카드 어디를 눌러도 S-20 으로 간다.
interface Props {
  posting: Posting
  /** 추천순일 때 일치율을 보여 준다 */
  showMatch?: boolean
}

const { posting, showMatch = false } = defineProps<Props>()

const MAX_NAMES = 3

function names(type: string): string[] {
  return posting.requirements.filter((r) => r.requirementType === type).map((r) => r.name)
}

// "필수: Java, SQL +1 · 우대: Docker" 모양으로 요약한다. 구분이 없는 요구 역량은 우대 뒤에 붙인다.
const summary = computed(() => {
  const groups: [string, string[]][] = [
    ['필수', names('REQUIRED')],
    ['우대', names('PREFERRED')],
    ['요구', names('UNSPECIFIED')],
  ]
  return groups
    .filter(([, list]) => list.length)
    .map(([label, list]) => {
      const shown = list.slice(0, MAX_NAMES).join(', ')
      const rest = list.length - MAX_NAMES
      return `${label}: ${shown}${rest > 0 ? ` 외 ${rest}` : ''}`
    })
})

const matchText = computed(() =>
  showMatch && posting.matchRate !== null
    ? `내 기록 일치 ${Math.round(posting.matchRate * 100)}%`
    : '',
)
</script>

<template>
  <BaseCard
    as="article"
    class="relative has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
  >
    <div class="flex items-start justify-between gap-3">
      <p class="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-body-sm text-ink-soft">
        <span class="font-semibold text-ink">{{ posting.company }}</span>
        <span v-if="posting.jobRoleName">{{ posting.jobRoleName }}</span>
        <span>{{ careerLabel(posting.careerCondition) }}</span>
      </p>
      <DeadlineBadge :end-date="posting.expiresAt" :expired="posting.expired" />
    </div>
    <h2 class="font-heading text-body-lg font-semibold break-words text-ink">
      <!-- 카드 어디를 눌러도 상세로 가도록 링크를 카드 전체로 넓힌다(after 가상 요소). -->
      <RouterLink
        class="text-ink no-underline after:absolute after:inset-0 focus-visible:outline-none"
        :to="{ name: 'PostingDetail', params: { id: posting.id } }"
      >
        {{ posting.title }}
      </RouterLink>
    </h2>
    <p v-if="summary.length" class="text-body-sm break-words text-ink-soft">
      {{ summary.join(' · ') }}
    </p>
    <p v-else class="text-body-sm text-ink-muted">요구 역량을 검수하고 있어요</p>
    <p v-if="matchText" class="text-caption font-semibold text-primary-ink">{{ matchText }}</p>
  </BaseCard>
</template>
