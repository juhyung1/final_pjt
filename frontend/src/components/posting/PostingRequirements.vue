<script setup lang="ts">
import { computed } from 'vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import type { RequirementGroups } from '@/types/posting'
import { requirementTerms } from '@/utils/highlightTerms'
import { groupRequirementCards } from '@/utils/requirementCards'
import RequirementCard from './RequirementCard.vue'

// S-20 요구 역량: 제목 + 카드 2열(필수 → 우대 → 구분 없음 순) + 아래 출처 안내 한 줄.
interface Props {
  groups: RequirementGroups
  hasRequirements: boolean
  company: string
  collectedAt: string | null
}

const { groups, company, collectedAt } = defineProps<Props>()

const items = computed(() => [...groups.required, ...groups.preferred, ...groups.unspecified])
const cards = computed(() => groupRequirementCards(items.value))
const terms = computed(() => requirementTerms(items.value))
const source = computed(() => `${company} 채용 페이지 원문`)
const collected = computed(() => {
  if (!collectedAt) return ''
  const [, month, day] = collectedAt.slice(0, 10).split('-')
  return ` · ${Number(month)}월 ${Number(day)}일 수집`
})
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="posting-requirements">
    <h2 id="posting-requirements" class="font-heading text-xl text-ink">요구 역량</h2>
    <BaseEmpty v-if="!hasRequirements" message="요구 역량을 검수하고 있어요." />
    <template v-else>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RequirementCard v-for="req in cards" :key="req.key" :item="req" :source="source" :terms="terms" />
      </div>
      <p class="text-xs text-text-muted">
        출처 · {{ company }} 채용 페이지{{ collected }} · 요구 역량은 원문에서 추출해 운영자가
        검수했어요
      </p>
    </template>
  </section>
</template>
