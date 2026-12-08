<script setup lang="ts">
import { computed } from 'vue'
import { evidenceTypeLabel } from '@/api/analyses'
import BaseChip from '@/components/common/BaseChip.vue'
import type { EvidenceItem } from '@/types/analysis'
import { evidenceBody, evidenceHead, evidenceLink } from '@/utils/analysisEvidence'
import { cn } from '@/utils/cn'

// S-11 근거 카드(Figma "근거 / …"): 위에 종류 칩 + 흐린 한 줄, 아래에 굵은 제목. 이어지는 기록이 있으면 카드 전체가 그 화면으로 가는 링크다.
interface Props {
  item: EvidenceItem
}

const props = defineProps<Props>()

const link = computed(() => evidenceLink(props.item))
</script>

<template>
  <component
    :is="link ? 'RouterLink' : 'div'"
    :to="link ?? undefined"
    :class="
      cn(
        'flex flex-col gap-1 rounded-row border border-line-soft bg-surface p-3 no-underline transition-colors duration-fast ease-out-soft',
        link && 'hover:bg-surface-soft',
      )
    "
  >
    <p class="flex items-center gap-1.5">
      <BaseChip>{{ evidenceTypeLabel(item.sourceType) }}</BaseChip>
      <span class="text-micro text-ink-muted">{{ evidenceHead(item) }}</span>
    </p>
    <p class="text-label font-semibold wrap-anywhere text-ink">{{ evidenceBody(item) }}</p>
  </component>
</template>
