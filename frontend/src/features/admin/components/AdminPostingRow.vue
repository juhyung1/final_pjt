<script setup lang="ts">
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import type { AiJobError, AiJobStatus } from '@/types/ai'
import type { AdminPostingItem } from '@/types/admin'

// A-01 공고 한 줄: 제목(상세 링크)·회사·직무·마감·구분·추출 상태와 수정·삭제·AI 추출·검수 링크.
interface Props {
  item: AdminPostingItem
  aiBusy: boolean
  /** 이 줄이 방금 AI 추출을 실행한 줄이면 진행 상태를 보여 준다. */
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
const STATUSES: Record<string, string> = {
  PENDING: '대기',
  RUNNING: '진행 중',
  SUCCEEDED: '완료',
  FAILED: '실패',
}

const splitText = SPLITS[item.evalSplit ?? 'NONE'] || item.evalSplit
const statusText = item.extractStatus
  ? STATUSES[item.extractStatus] || item.extractStatus
  : '실행 전'
</script>

<template>
  <div class="flex flex-col gap-2 rounded-row border border-line p-4">
    <RouterLink
      class="font-semibold text-primary-600"
      :to="{ name: 'PostingDetail', params: { id: item.id } }"
    >
      {{ item.title }}
    </RouterLink>
    <p>{{ item.company }} · {{ item.jobRoleName }} · 마감 {{ item.expiresAt || '미정' }}</p>
    <p>{{ splitText }} · 추출 {{ statusText }}</p>
    <div class="flex flex-wrap items-center gap-3">
      <BaseButton size="sm" variant="secondary" @click="$emit('edit', item)">수정</BaseButton>
      <BaseButton size="sm" variant="danger" @click="$emit('delete', item)">삭제</BaseButton>
      <BaseButton
        size="sm"
        :disabled="aiBusy || ['PENDING', 'RUNNING'].includes(item.extractStatus ?? '')"
        @click="$emit('extract', item)"
      >
        AI 추출 실행
      </BaseButton>
      <RouterLink
        class="text-primary-600"
        :to="{ name: 'AdminRequirement', query: { postingId: item.id } }"
      >
        추출 검수
      </RouterLink>
    </div>
    <AiStatus v-if="showAi" :status="aiStatus" :error="aiError" @retry="$emit('retry')">
      <span>검수 화면에서 기존 결과를 확인할 수 있어요.</span>
    </AiStatus>
  </div>
</template>
