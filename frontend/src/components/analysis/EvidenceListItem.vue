<script setup lang="ts">
import { computed } from 'vue'
import { evidenceTypeLabel } from '@/api/analyses'
import BaseChip from '@/components/common/BaseChip.vue'
import type { EvidenceItem } from '@/types/analysis'
import { evidenceFacts, evidenceLevelLabel, evidenceLink } from '@/utils/analysisEvidence'

// 근거 한 줄: 종류·날짜, 제목, 역량 태그, 체크인 값, 기록 보기 링크.
interface Props {
  item: EvidenceItem
}

const props = defineProps<Props>()

const facts = computed(() => evidenceFacts(props.item))
const link = computed(() => evidenceLink(props.item))
</script>

<template>
  <div class="flex flex-col gap-2">
    <p class="flex items-center gap-2 text-body-sm text-ink-muted">
      <BaseChip tone="neutral">{{ evidenceTypeLabel(item.sourceType) }}</BaseChip>
      <time v-if="item.doneDate" :datetime="item.doneDate">{{ item.doneDate }}</time>
    </p>
    <p v-if="item.title" class="wrap-anywhere text-body-md text-ink">{{ item.title }}</p>
    <ul v-if="item.tags.length" class="flex flex-wrap gap-1">
      <li v-for="tag in item.tags" :key="tag.competencyId">
        <BaseChip tone="primary">
          {{ tag.name }}<template v-if="tag.level"> · {{ evidenceLevelLabel(tag.level) }}</template>
        </BaseChip>
      </li>
    </ul>
    <dl v-if="facts.length" class="m-0 flex flex-wrap gap-x-4 gap-y-1 text-body-sm">
      <div v-for="[label, value] in facts" :key="label" class="flex gap-2">
        <dt class="text-ink-muted">{{ label }}</dt>
        <dd class="m-0 text-ink">{{ value }}</dd>
      </div>
    </dl>
    <RouterLink v-if="link" :to="link" class="text-body-sm text-primary"> 기록 보기 </RouterLink>
  </div>
</template>
