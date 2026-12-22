<script setup lang="ts">
import { useId } from 'vue'
import { proposalEvidenceLabel } from '@/api/experiments'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { useRememberedFlag } from '@/composables/useRememberedFlag'
import type { ProposalEvidence } from '@/types/experiment'
import { proposalEvidenceSummary } from '@/utils/proposalEvidence'

// 제안 카드의 근거 줄(Figma "근거 · 기록 2건 · 체크아웃 1건 · 보기 →")과 펴 보는 근거 목록.
// 경험·체크아웃은 경험 기록(S-08)으로, 공고 문장은 공고 상세(S-20)로 잇는다.
interface Props {
  evidence: ProposalEvidence[]
}

const { evidence } = defineProps<Props>()

const listId = useId()
// 펼쳐 둔 근거는 상세에 다녀와도 그대로 둔다(제안마다 따로 기억)
const open = useRememberedFlag(`proposal-evidence-${evidence[0]?.key ?? 'none'}`)
</script>

<template>
  <div class="flex flex-col gap-2 text-label">
    <p class="flex items-center gap-2">
      <span class="font-semibold text-ink">근거</span>
      <span class="text-ink-soft">{{ proposalEvidenceSummary(evidence) }}</span>
      <BaseTextButton
        v-if="evidence.length"
        :aria-expanded="open"
        :aria-controls="listId"
        @click="open = !open"
      >
        {{ open ? '접기' : '보기 →' }}
      </BaseTextButton>
    </p>
    <BaseCollapse :open="open" :id="listId" class="-mt-2">
      <ul class="m-0 flex list-disc flex-col gap-1 pt-2 pl-4 text-sm">
        <li v-for="item in evidence" :key="item.key">
          <RouterLink
            v-if="item.experienceId != null"
            class="text-primary-600"
            :to="{ name: 'ExperienceDetail', params: { id: item.experienceId } }"
          >
            {{ item.title || `경험 기록 ${item.experienceId}` }}
          </RouterLink>
          <RouterLink
            v-else-if="item.postingId != null"
            class="text-primary-600"
            :to="{ name: 'PostingDetail', params: { id: item.postingId } }"
          >
            {{ item.title || `공고 ${item.postingId}` }}
          </RouterLink>
          <span v-else>{{ item.title }}</span>
          <span v-if="proposalEvidenceLabel(item.sourceType)" class="text-ink-muted">
            ({{ proposalEvidenceLabel(item.sourceType) }})
          </span>
        </li>
      </ul>
    </BaseCollapse>
  </div>
</template>
