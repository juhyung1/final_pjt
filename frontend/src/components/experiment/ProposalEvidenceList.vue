<script setup lang="ts">
import { ref, useId } from 'vue'
import { proposalEvidenceLabel } from '@/api/experiments'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { ProposalEvidence } from '@/types/experiment'

// 제안 카드의 근거 건수와 접고 펴는 근거 목록. 경험·체크인은 경험 기록(S-08)으로, 공고 문장은 공고 상세(S-20)로 잇는다.
interface Props {
  evidence: ProposalEvidence[]
}

defineProps<Props>()

const listId = useId()
const open = ref(false)
</script>

<template>
  <div class="text-sm">
    <p class="flex items-center gap-2">
      근거 {{ evidence.length }}건
      <BaseTextButton
        v-if="evidence.length"
        :aria-expanded="open"
        :aria-controls="listId"
        @click="open = !open"
      >
        {{ open ? '접기' : '보기' }}
      </BaseTextButton>
    </p>
    <ul v-if="open" :id="listId" class="mt-2 flex list-disc flex-col gap-1 pl-4">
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
  </div>
</template>
