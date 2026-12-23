<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'
import { monthDayOf } from '@/utils/shortDate'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { AiJobError, AiJobStatus } from '@/types/ai'
import type { AdminPostingItem } from '@/types/admin'
import { POSTING_COLUMN } from '../adminPostingColumns'
import { extractDisabledReason } from '../adminPostingRules'
import { TABLE_ROW, TABLE_TITLE, type AdminStatusTone } from '../adminTable'
import AdminTableStatus from './AdminTableStatus.vue'

// A-01 공고 한 줄: 제목(상세 링크, 두 줄까지)·회사·직무·마감(12/21)·용도·추출 상태와 버튼 하나, 작은 "수정".
// 버튼은 상태에 맞는 하나다: 추출 전 "AI 추출", 실패 "다시 시도", 완료 "검수". 삭제와 다시 추출은 수정 창에 있다.
// 이 줄이 방금 AI 추출을 실행했으면 아래에 진행 띠를 보인다.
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
  (e: 'extract', item: AdminPostingItem): void
  (e: 'retry'): void
}>()

const SPLITS: Record<string, string> = { TUNE: '조정용', EVAL: '평가용', NONE: '미지정' }
const STATUSES: Record<string, { label: string; tone: AdminStatusTone }> = {
  PENDING: { label: '대기', tone: 'waiting' },
  RUNNING: { label: '추출 중', tone: 'active' },
  SUCCEEDED: { label: '완료', tone: 'done' },
  FAILED: { label: '실패', tone: 'failed' },
}

const extractReason = computed(() => extractDisabledReason(item.evalSplit))
const isExtracting = computed(() => ['PENDING', 'RUNNING'].includes(item.extractStatus ?? ''))
const splitText = computed(() => SPLITS[item.evalSplit ?? 'NONE'] || item.evalSplit)
const status = computed(() =>
  item.extractStatus
    ? (STATUSES[item.extractStatus] ?? { label: item.extractStatus, tone: 'idle' as const })
    : { label: '추출 전', tone: 'idle' as const },
)
</script>

<template>
  <div>
    <div :class="TABLE_ROW">
      <RouterLink
        :class="
          cn(
            'line-clamp-2 text-body-md font-semibold break-words text-ink no-underline hover:text-primary-600',
            TABLE_TITLE,
          )
        "
        :to="{ name: 'PostingDetail', params: { id: item.id } }"
      >
        {{ item.title }}
      </RouterLink>
      <p :class="cn('break-words', POSTING_COLUMN.company)">{{ item.company }}</p>
      <p :class="cn('break-words', POSTING_COLUMN.job)">{{ item.jobRoleName }}</p>
      <p :class="cn('tabular-nums', POSTING_COLUMN.due)">
        <span class="text-text-muted lg:hidden">마감 </span
        >{{ monthDayOf(item.expiresAt) || '상시' }}
      </p>
      <p :class="POSTING_COLUMN.split">
        <span class="text-text-muted lg:hidden">용도 </span>{{ splitText }}
      </p>
      <div :class="POSTING_COLUMN.status">
        <AdminTableStatus :tone="status.tone">{{ status.label }}</AdminTableStatus>
      </div>
      <div :class="cn('flex items-center gap-3 lg:justify-end', POSTING_COLUMN.actions)">
        <BaseButton
          v-if="item.extractStatus === 'SUCCEEDED'"
          size="sm"
          variant="secondary"
          :to="{ name: 'AdminRequirement', query: { postingId: item.id } }"
          :aria-label="`${item.title} 검수`"
        >
          검수
        </BaseButton>
        <BaseButton
          v-else-if="!isExtracting"
          size="sm"
          variant="secondary"
          :disabled="aiBusy || Boolean(extractReason)"
          :disabled-reason="extractReason || undefined"
          @click="$emit('extract', item)"
        >
          {{ item.extractStatus === 'FAILED' ? '다시 시도' : 'AI 추출' }}
        </BaseButton>
        <BaseTextButton
          size="sm"
          tone="muted"
          :aria-label="`${item.title} 수정`"
          @click="$emit('edit', item)"
          >수정</BaseTextButton
        >
      </div>
    </div>
    <AiStatus
      v-if="showAi"
      class="mx-5 mb-4"
      :status="aiStatus"
      :error="aiError"
      feature="EXTRACT"
      @retry="$emit('retry')"
    >
      <span>검수 화면에서 기존 결과를 확인할 수 있어요.</span>
    </AiStatus>
  </div>
</template>
