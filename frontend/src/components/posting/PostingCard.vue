<script setup>
import { computed } from 'vue'
import { careerLabel } from '@/api/postings'
import BaseCard from '@/components/base/BaseCard.vue'
import DeadlineBadge from './DeadlineBadge.vue'

// S-19 등록 공고 카드: 회사 · 제목 · 직무 · 마감(D-n) · 요구 역량 일부. 카드 어디를 눌러도 S-20 으로 간다.
const props = defineProps({
  posting: { type: Object, required: true },
  showMatch: { type: Boolean, default: false }, // 추천순일 때 일치율을 보여 준다
})

const MAX_NAMES = 3

function names(type) {
  return props.posting.requirements.filter((r) => r.requirementType === type).map((r) => r.name)
}

// "필수: Java, SQL +1 · 우대: Docker" 모양으로 요약한다. 구분이 없는 요구 역량은 우대 뒤에 붙인다.
const summary = computed(() => {
  const groups = [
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
  props.showMatch && props.posting.matchRate !== null
    ? `내 기록 일치 ${Math.round(props.posting.matchRate * 100)}%`
    : '',
)
</script>

<template>
  <BaseCard as="article" class="card">
    <div class="card__top">
      <p class="card__meta">
        <span class="card__company">{{ posting.company }}</span>
        <span v-if="posting.jobRoleName">{{ posting.jobRoleName }}</span>
        <span>{{ careerLabel(posting.careerCondition) }}</span>
      </p>
      <DeadlineBadge :end-date="posting.expiresAt" :expired="posting.expired" />
    </div>
    <h2 class="card__title">
      <RouterLink class="card__link" :to="{ name: 'PostingDetail', params: { id: posting.id } }">
        {{ posting.title }}
      </RouterLink>
    </h2>
    <p v-if="summary.length" class="card__reqs">{{ summary.join(' · ') }}</p>
    <p v-else class="card__reqs card__reqs--empty">요구 역량을 검수하고 있어요</p>
    <p v-if="matchText" class="card__match">{{ matchText }}</p>
  </BaseCard>
</template>

<style scoped>
.card {
  position: relative;
}

.card:has(.card__link:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
  border-radius: var(--radius-lg);
}

.card__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  min-width: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.card__company {
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.card__title {
  margin-top: var(--space-2);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
  overflow-wrap: anywhere;
}

.card__link {
  color: var(--color-text);
  text-decoration: none;
}

/* 카드 어디를 눌러도 상세로 가도록 링크를 카드 전체로 넓힌다. */
.card__link::after {
  content: '';
  position: absolute;
  inset: 0;
}

.card__link:focus-visible {
  outline: none;
}

.card__reqs {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-neutral-700);
  overflow-wrap: anywhere;
}

.card__reqs--empty {
  color: var(--color-text-muted);
}

.card__match {
  margin-top: var(--space-1);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary-700);
}
</style>
