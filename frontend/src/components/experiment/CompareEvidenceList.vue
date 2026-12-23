<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'
import type { CompareEvidence } from '@/types/compare'
import { shortDate } from '@/utils/analysisEvidence'

// S-16 "새 근거": 후 분석에만 있는 근거. 한 줄마다 종류·날짜(작은 글)와 제목. 제목을 누르면 원래 기록으로 간다.
// 경험·체크아웃은 경험 상세(S-08)로, 회고는 실험 상세(S-14)로 잇는다.
interface Props {
  items: CompareEvidence[]
  linkOf: (item: CompareEvidence) => RouteLocationRaw | null
}

const { items, linkOf } = defineProps<Props>()

const rows = computed(() => items.map((item) => ({ item, to: linkOf(item) })))

const TYPE_LABELS: Record<string, string> = {
  EXPERIENCE: '경험',
  CHECKIN: '체크아웃',
  RETRO: '회고',
}
</script>

<template>
  <BaseCard gap="tight">
    <template #header>
      <h2 class="border-b border-line pb-3 font-heading text-title-sm text-ink">
        새 근거 <span class="text-sm text-ink-soft">{{ items.length }}건</span>
      </h2>
    </template>
    <ul class="flex list-none flex-col divide-y divide-line-soft">
      <li v-for="{ item, to } in rows" :key="item.key" class="flex flex-col gap-0.5 py-2.5">
        <span class="text-xs text-ink-muted">{{
          [TYPE_LABELS[item.sourceType] ?? '근거', item.date && shortDate(item.date)]
            .filter(Boolean)
            .join(' · ')
        }}</span>
        <RouterLink
          v-if="to"
          class="text-sm font-semibold wrap-anywhere text-ink no-underline hover:text-primary-600"
          :to="to"
          >{{ item.title || '제목 없음' }}</RouterLink
        >
        <span v-else class="text-sm font-semibold wrap-anywhere text-ink">{{
          item.title || '제목 없음'
        }}</span>
      </li>
    </ul>
  </BaseCard>
</template>
