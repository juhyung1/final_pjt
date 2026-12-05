<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompareEvidence } from '@/types/compare'
import type { RouteLocationRaw } from 'vue-router'

// S-16 "새 근거": 후 분석에만 있는 근거. 경험·체크인은 경험 상세(S-08)로, 회고는 실험 상세(S-14)로 잇는다.
interface Props {
  items: CompareEvidence[]
  linkOf: (item: CompareEvidence) => RouteLocationRaw | null
}

const { items, linkOf } = defineProps<Props>()

const rows = computed(() => items.map((item) => ({ item, to: linkOf(item) })))

const TYPE_LABELS: Record<string, string> = {
  EXPERIENCE: '경험',
  CHECKIN: '체크인',
  RETRO: '실험 회고',
}
</script>

<template>
  <BaseCard title="새 근거">
    <ul class="flex flex-col gap-3">
      <li
        v-for="{ item, to } in rows"
        :key="item.key"
        class="flex flex-wrap items-baseline gap-x-3 gap-y-1 break-words"
      >
        <BaseChip tone="neutral">{{ TYPE_LABELS[item.sourceType] ?? '근거' }}</BaseChip>
        <RouterLink v-if="to" class="text-primary" :to="to">
          {{ item.title || '제목 없음' }}
        </RouterLink>
        <span v-else>{{ item.title || '제목 없음' }}</span>
        <span v-if="item.date" class="text-body-sm text-ink-muted">{{ item.date }}</span>
      </li>
    </ul>
  </BaseCard>
</template>
