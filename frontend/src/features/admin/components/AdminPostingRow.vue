<script setup lang="ts">
import { computed } from 'vue'
import { monthDayOf } from '@/utils/shortDate'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { AiJobError, AiJobStatus } from '@/types/ai'
import type { AdminPostingItem } from '@/types/admin'
import { POSTING_COLUMN } from '../adminPostingColumns'
import { extractDisabledReason } from '../adminPostingRules'

// A-01 공고 한 줄: 제목(상세 링크)·회사·직무·마감(12/21)·용도·추출 상태 칩(완료면 "검수 →")과
// "AI 추출"(실패면 "다시 시도")·수정·삭제. 이 줄이 방금 AI 추출을 실행했으면 아래에 진행 띠를 보인다.
interface Props {
  item: AdminPostingItem
  aiBusy: boolean
  showAi: boolean
  aiStatus: AiJobStatus
  aiError: AiJobError | null
}

const { item } = defineProps<Props>()
defineEmits<{
  (e: 'edit', item: AdminPostingItem): void
  (e: 'delete', item: AdminPostingItem): void
  (e: 'extract', item: AdminPostingItem): void
  (e: 'retry'): void
}>()

const SPLITS: Record<string, string> = { TUNE: '조정용', EVAL: '평가용', NONE: '미지정' }
type ChipTone = 'success' | 'neutral' | 'danger' | 'idle'
const STATUSES: Record<string, { label: string; tone: ChipTone }> = {
  PENDING: { label: '대기', tone: 'neutral' },
  RUNNING: { label: '추출 중', tone: 'neutral' },
  SUCCEEDED: { label: '완료', tone: 'success' },
  FAILED: { label: '실패', tone: 'danger' },
}

const extractReason = computed(() => extractDisabledReason(item.evalSplit))
const splitText = computed(() => SPLITS[item.evalSplit ?? 'NONE'] || item.evalSplit)
const status = computed(() =>
  item.extractStatus
    ? (STATUSES[item.extractStatus] ?? { label: item.extractStatus, tone: 'neutral' as ChipTone })
    : { label: '실행 전', tone: 'idle' as ChipTone },
)
</script>

<template>
  <div class="flex flex-col gap-2 px-5 py-4 text-label text-ink">
    <div class="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
      <RouterLink
        class="min-w-0 flex-1 text-body-md font-bold text-ink no-underline hover:underline lg:truncate"
        :to="{ name: 'PostingDetail', params: { id: item.id } }"
      >
        {{ item.title }}
      </RouterLink>
      <p :class="POSTING_COLUMN.company">{{ item.company }}</p>
      <p :class="POSTING_COLUMN.job">{{ item.jobRoleName }}</p>
      <p :class="POSTING_COLUMN.due">
        <span class="text-text-muted lg:hidden">마감 </span
        >{{ monthDayOf(item.expiresAt) || '미정' }}
      </p>
      <p :class="POSTING_COLUMN.split">{{ splitText }}</p>
      <div :class="['flex items-center gap-2', POSTING_COLUMN.status]">
        <BaseChip :tone="status.tone" shape="pill">{{ status.label }}</BaseChip>
        <RouterLink
          v-if="item.extractStatus === 'SUCCEEDED'"
          class="text-xs font-semibold text-primary-600"
          :to="{ name: 'AdminRequirement', query: { postingId: item.id } }"
        >
          검수 →
        </RouterLink>
      </div>
      <div :class="['flex items-center gap-2', POSTING_COLUMN.actions]">
        <BaseButton
          size="sm"
          variant="secondary"
          :disabled="aiBusy || Boolean(extractReason)"
          :disabled-reason="extractReason || undefined"
          :loading="['PENDING', 'RUNNING'].includes(item.extractStatus ?? '')"
          loading-text="추출 중…"
          @click="$emit('extract', item)"
        >
          {{ item.extractStatus === 'FAILED' ? '다시 시도' : 'AI 추출' }}
        </BaseButton>
        <BaseTextButton @click="$emit('edit', item)">수정</BaseTextButton>
        <BaseTextButton tone="danger" @click="$emit('delete', item)">삭제</BaseTextButton>
      </div>
    </div>
    <AiStatus
      v-if="showAi"
      :status="aiStatus"
      :error="aiError"
      feature="EXTRACT"
      @retry="$emit('retry')"
    >
      <span>검수 화면에서 기존 결과를 확인할 수 있어요.</span>
    </AiStatus>
  </div>
</template>
