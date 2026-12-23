<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import AiProgress from './AiProgress.vue'
import AiStopButton from './AiStopButton.vue'
import type { AiFeature, AiJobError, AiJobStatus } from '@/types/ai'
import { aiErrorMessage, aiFailureChip, canRetryAiError } from '@/utils/aiErrorMessage'
import { cn } from '@/utils/cn'

// useAiJob 의 status 를 받아 요청 중 / 완료 / 실패·재시도 / 시간 초과를 보여 준다(Figma "AI 상태 / AiStatus").
// 요청 중은 점 그림(AiProgress), 완료는 작은 색 글자 한 줄이고 둘 다 상자가 없다(12/23 목업 v2).
// 실패·시간 초과·중단은 띠 하나(왼쪽 18·오른쪽 14·위아래 14, 모서리 10, 간격 10)에 상태 + 굵은 한 줄 + 오른쪽 끝 버튼이다.
// 실패·시간 초과일 때는 slot(기본 문구: 규칙 점수는 그대로 보여 준다)을 띠 아래에 함께 보여 준다.
interface Props {
  status: AiJobStatus
  error?: AiJobError | null
  /** 주면 오류 문구를 이 기능에 맞게 더 구체적으로 보인다(없으면 공통 문구) */
  feature?: AiFeature
  /** 주면 요청 중 3초 뒤부터 이 문구를 아래 줄에 보여 준다(AiWaitStages. 진행 단계가 아니라 추정 시간 안내) */
  stages?: readonly string[]
  /** true 면 요청 중에 중단(■) 버튼을 보인다. 누르면 cancel 을 알린다(서버 작업까지 멈추는 일은 useAiJob.cancel 이 한다) */
  cancelable?: boolean
  /** true 이고 status 가 idle 이면 "중단했어요" 줄과 [다시 시도] 버튼을 보인다. 부모가 useAiJob 의 stoppedWaiting 을 넘기고 resume 이벤트에서 ai.resume() 을 부른다(중단한 작업을 다시 실행해서 새 작업을 만들지 않는다) */
  resumable?: boolean
}

const {
  status,
  error = null,
  feature = undefined,
  stages = undefined,
  cancelable = false,
  resumable = false,
} = defineProps<Props>()

defineEmits<{ (e: 'retry'): void; (e: 'cancel'): void; (e: 'resume'): void }>()

type Tone = 'info' | 'warning' | 'danger'

interface View {
  tone: Tone
  /** 띠 왼쪽의 상태 이름(실패·시간 초과) */
  chip?: string
  text: string
  busy?: boolean
  /** 실패·시간 초과 띠(아래 안내 문구를 함께 보인다) */
  retry?: boolean
  /** [다시 시도] 버튼을 보일지(하루 한도 429 는 다시 보내도 소용없어 숨긴다) */
  canRetry?: boolean
}

const view = computed<View | null>(() => {
  switch (status) {
    case 'pending':
      return { tone: 'info', text: 'AI에 요청하고 있어요.', busy: true }
    case 'running':
      return {
        tone: 'info',
        text: 'AI가 분석하는 중이에요. 잠시만 기다려 주세요.',
        busy: true,
      }
    case 'succeeded':
      return { tone: 'info', text: 'AI 분석이 끝났어요.' }
    case 'failed': {
      // 실패 표시는 실제 상태에 맞춘다: 한도 초과·잠시 후 다시·준비 중은 경고색, 그 밖의 실패만 빨강.
      const chip = aiFailureChip(error?.code, error?.status)
      return {
        tone: chip.tone,
        chip: chip.label,
        text: aiErrorMessage(error?.code, feature, error?.message),
        retry: true,
        canRetry: canRetryAiError(error),
      }
    }
    case 'timeout':
      return {
        tone: 'warning',
        chip: '시간 초과',
        text: aiErrorMessage('AI_TIMEOUT', feature),
        retry: true,
        canRetry: true,
      }
    default:
      return null
  }
})

// 띠 배경·글자색과 상태 그림.
const TONE_CLASSES = {
  info: 'bg-primary-50 text-primary-800',
  warning: 'bg-notice-bg text-warning-600',
  danger: 'bg-danger-50 text-danger-ink',
} as const
const MARKS = {
  info: 'active',
  warning: 'attention',
  danger: 'failed',
} as const
</script>

<template>
  <div v-if="view || (status === 'idle' && resumable)" role="status" class="flex flex-col gap-2">
    <div
      v-if="!view"
      :class="
        cn(
          'flex flex-wrap items-center gap-2.5 rounded-row py-3.5 pr-3.5 pl-4.5',
          TONE_CLASSES.info,
        )
      "
    >
      <p class="min-w-0 flex-auto text-sm font-semibold">중단했어요.</p>
      <BaseButton variant="secondary" size="sm" @click="$emit('resume')">다시 시도</BaseButton>
    </div>
    <div
      v-else-if="view.retry"
      :class="
        cn(
          'flex flex-wrap items-center gap-2.5 rounded-row py-3.5 pr-3.5 pl-4.5',
          TONE_CLASSES[view.tone],
        )
      "
    >
      <BaseStatus :mark="MARKS[view.tone]">{{ view.chip }}</BaseStatus>
      <p class="min-w-0 flex-auto text-sm font-semibold">{{ view.text }}</p>
      <BaseButton v-if="view.canRetry" variant="secondary" size="sm" @click="$emit('retry')">
        다시 시도
      </BaseButton>
    </div>
    <AiProgress v-else-if="view.busy" :text="view.text" :stages="stages">
      <AiStopButton v-if="view.busy && cancelable" @click="$emit('cancel')" />
    </AiProgress>
    <p v-else class="text-xs font-semibold text-primary-600">{{ view.text }}</p>
    <!-- 하단 안내는 [다시 시도] 버튼과 함께 보이고 함께 숨는다(canRetry). 429 문구는 위 띠에 그대로 남는다 -->
    <p v-if="view?.retry && view?.canRetry" class="text-xs text-ink-muted">
      <slot>AI 분석이 안 돼도 규칙 점수는 그대로 보여 드려요.</slot>
    </p>
  </div>
</template>
