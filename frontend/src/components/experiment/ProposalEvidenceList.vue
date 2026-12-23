<script setup lang="ts">
import { computed, useId } from 'vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { useRememberedFlag } from '@/composables/useRememberedFlag'
import type { ProposalEvidence } from '@/types/experiment'
import { groupProposalEvidence, SOURCES_SHOWN } from '@/utils/proposalEvidence'
import ProposalEvidenceRow from './ProposalEvidenceRow.vue'

// 제안의 근거(12/23): 같은 경험은 한 줄로 합치고, 두 줄만 보인 뒤 나머지는 "…외 N건"을 눌러 편다.
interface Props {
  proposalId: number
  evidence: ProposalEvidence[]
  /** 공고 id → "회사 · 공고 이름" */
  postingNames: ReadonlyMap<number, string>
}

const { proposalId, evidence, postingNames } = defineProps<Props>()

const listId = useId()
// 펼쳐 둔 근거는 상세에 다녀와도 그대로 둔다(제안마다 따로 기억)
const isOpen = useRememberedFlag(`proposal-evidence-${proposalId}`)
const sources = computed(() => groupProposalEvidence(evidence))
const shown = computed(() => sources.value.slice(0, SOURCES_SHOWN))
const rest = computed(() => sources.value.slice(SOURCES_SHOWN))
</script>

<template>
  <div class="flex flex-col gap-1">
    <p class="text-xs font-semibold text-ink-muted">근거</p>
    <p v-if="!sources.length" class="text-sm text-ink-soft">근거로 쓴 기록이 없어요.</p>
    <ul v-else class="m-0 flex list-none flex-col gap-1 p-0">
      <ProposalEvidenceRow
        v-for="source in shown"
        :key="source.key"
        :source="source"
        :posting-names="postingNames"
      />
    </ul>
    <template v-if="rest.length">
      <BaseCollapse :id="listId" :open="isOpen" class="-mt-1">
        <ul class="m-0 flex list-none flex-col gap-1 p-0 pt-1">
          <ProposalEvidenceRow
            v-for="source in rest"
            :key="source.key"
            :source="source"
            :posting-names="postingNames"
          />
        </ul>
      </BaseCollapse>
      <BaseTextButton
        class="self-start"
        size="sm"
        tone="muted"
        :aria-expanded="isOpen"
        :aria-controls="listId"
        @click="isOpen = !isOpen"
      >
        {{ isOpen ? '접기' : `…외 ${rest.length}건` }}
      </BaseTextButton>
    </template>
  </div>
</template>
