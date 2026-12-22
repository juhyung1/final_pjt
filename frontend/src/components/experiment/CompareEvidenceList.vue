<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompareEvidence } from '@/types/compare'
import { shortDate } from '@/utils/analysisEvidence'
import AnalysisCardTitle from '../analysis/AnalysisCardTitle.vue'

// S-16 "새 근거"(Figma): 후 분석에만 있는 근거. 제목 옆에 "3건" 칩, 한 줄마다 종류 칩 + 굵은 제목 + 흐린 날짜 + 오른쪽 끝 "보기 →".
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
      <AnalysisCardTitle title="새 근거"
        ><BaseChip>{{ items.length }}건</BaseChip></AnalysisCardTitle
      >
    </template>
    <ul class="m-0 flex list-none flex-col gap-2.5 p-0">
      <li
        v-for="{ item, to } in rows"
        :key="item.key"
        class="flex flex-wrap items-center gap-2.5 rounded-row border border-line-soft bg-surface p-3.5"
      >
        <BaseChip>{{ TYPE_LABELS[item.sourceType] ?? '근거' }}</BaseChip>
        <span class="text-sm font-semibold wrap-anywhere text-ink">{{
          item.title || '제목 없음'
        }}</span>
        <span v-if="item.date" class="text-xs text-ink-muted">{{ shortDate(item.date) }}</span>
        <RouterLink
          v-if="to"
          class="ml-auto text-label font-semibold text-primary-600 no-underline"
          :to="to"
        >
          보기 →
        </RouterLink>
      </li>
    </ul>
  </BaseCard>
</template>
