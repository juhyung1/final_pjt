<script setup lang="ts">
import { computed } from 'vue'
import { statusOf } from '@/api/analyses'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import type { Analysis } from '@/types/analysis'
import { chipToneOf } from '@/utils/analysisTone'
import { ROLE_CARD_DISABLED_REASON } from '@/features/analysis/analysisEntryRules'

// S-10 제목 줄(Figma "분석 상태"): 마지막 분석 기간(#272 문구), 상태 칩, 다시 분석(손으로 그린 버튼), 진행 기록 보기·직무 희망 카드(링크형 ghost 버튼).
interface Props {
  analysis: Analysis | null
  running: boolean
}

const { analysis } = defineProps<Props>()
defineEmits<{ (e: 'role-card'): void; (e: 'rerun'): void }>()

const status = computed(() => (analysis ? statusOf(analysis.status) : null))
</script>

<template>
  <BasePageHeader
    title="직무 분석"
    description="직무별로 해 본 정도와 다시 하고 싶은 정도를 함께 봐요."
  >
    <div class="flex flex-wrap gap-2" :class="analysis ? 'items-center' : 'items-start'">
      <p v-if="analysis" class="text-sm text-text-muted">
        마지막 분석 기간
        <time :datetime="analysis.periodStart">{{ analysis.periodStart }}</time>
        ~
        <time :datetime="analysis.periodEnd">{{ analysis.periodEnd }}</time>
      </p>
      <BaseChip v-if="status" :tone="chipToneOf(status.tone)">{{ status.label }}</BaseChip>
      <BaseButton
        v-if="analysis"
        variant="secondary"
        size="md"
        :loading="running"
        loading-text="분석 중…"
        @click="$emit('rerun')"
      >
        다시 분석
      </BaseButton>
      <BaseButton variant="ghost" size="md" :to="{ name: 'AnalysisProgress' }">
        진행 기록 보기
      </BaseButton>
      <BaseButton
        variant="ghost"
        size="md"
        :disabled="!analysis"
        :disabled-reason="ROLE_CARD_DISABLED_REASON"
        @click="$emit('role-card')"
      >
        직무 희망 카드
      </BaseButton>
      <BaseButton variant="ghost" size="md" :to="{ name: 'Shares' }">공유 관리</BaseButton>
    </div>
  </BasePageHeader>
</template>
