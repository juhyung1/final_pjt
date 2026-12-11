<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import AiWaitStages from './AiWaitStages.vue'
import { useToast } from '@/features/notification/composables/useToast'
import type { AiFeature, AiJobError, AiJobStatus } from '@/types/ai'
import { aiErrorMessage, aiFailureChip, canRetryAiError } from '@/utils/aiErrorMessage'
import { cn } from '@/utils/cn'

// useAiJob 의 status 를 받아 요청 중 / 완료 / 실패·재시도 / 시간 초과를 보여 준다(Figma "AI 상태 / AiStatus").
// 띠 하나(왼쪽 18·오른쪽 14·위아래 14, 모서리 10, 간격 10)에 칩 + 굵은 한 줄 + 오른쪽 끝 버튼이다.
// 실패·시간 초과일 때는 slot(기본 문구: 규칙 점수는 그대로 보여 준다)을 띠 아래에 함께 보여 준다.
interface Props {
  status: AiJobStatus
  error?: AiJobError | null
  /** 주면 오류 문구를 이 기능에 맞게 더 구체적으로 보인다(없으면 공통 문구) */
  feature?: AiFeature
  /** 주면 요청 중 3초 뒤부터 이 문구를 띠 아래에 보여 준다(AiWaitStages. 진행 단계가 아니라 추정 시간 안내) */
  stages?: readonly string[]
  /** true 면 요청 중에 [그만 기다리기] 버튼을 보인다. 누르면 cancel 을 알리고 "기다리기를 멈췄어요" 토스트를 띄운다(서버에 작업 취소 API 가 없어서 기다림만 멈춘다. 폴링을 끊고 처음 상태로 돌리는 일은 부모가 한다) */
  cancelable?: boolean
  /** true 이고 status 가 idle 이면 "기다리기를 멈췄어요" 줄과 [결과 다시 보기] 버튼을 보인다. 부모가 useAiJob 의 stoppedWaiting 을 넘기고 resume 이벤트에서 ai.resume() 을 부른다(같은 Idempotency-Key 로 다시 보내 서버가 기존 작업을 돌려주므로 한도를 다시 쓰지 않는다) */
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

const emit = defineEmits<{ (e: 'retry'): void; (e: 'cancel'): void; (e: 'resume'): void }>()

// 요청 중(pending·running)이 30초 넘게 이어지면 기다려 달라는 안내를 보인다. 요청이 끝나거나 기다리기를 멈추면 지운다.
const SLOW_NOTICE_MS = 30_000
const isSlow = ref(false)
let slowTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => status === 'pending' || status === 'running',
  (isBusy) => {
    clearTimeout(slowTimer)
    isSlow.value = false
    if (isBusy) slowTimer = setTimeout(() => (isSlow.value = true), SLOW_NOTICE_MS)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(slowTimer))

const { showToast } = useToast()
function cancel() {
  emit('cancel')
  showToast({ title: '기다리기를 멈췄어요', icon: 'bell' })
}

type Tone = 'info' | 'success' | 'warning' | 'danger'

interface View {
  tone: Tone
  chip: string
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
      return { tone: 'info', chip: '요청 중', text: 'AI에 요청하고 있어요.', busy: true }
    case 'running':
      return {
        tone: 'info',
        chip: '분석 중',
        text: 'AI가 분석하는 중이에요. 잠시만 기다려 주세요.',
        busy: true,
      }
    case 'succeeded':
      return { tone: 'success', chip: '완료', text: 'AI 분석이 끝났어요.' }
    case 'failed': {
      // 실패 칩은 실제 상태에 맞춘다: 한도 초과·잠시 후 다시·준비 중은 경고색, 그 밖의 실패만 빨강.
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

// 띠 배경·글자색과 칩 모양(실패는 연한 빨강 위라 흰 칩).
const TONE_CLASSES: Record<Tone, string> = {
  info: 'bg-primary-50 text-primary-800',
  success: 'bg-success-50 text-success-600',
  warning: 'bg-notice-bg text-warning-600',
  danger: 'bg-danger-50 text-danger-ink',
}
const CHIP_TONES = {
  info: 'primary',
  success: 'success',
  warning: 'alert',
  danger: 'danger-inverse',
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
      <p class="min-w-0 flex-auto text-sm font-semibold">
        기다리기를 멈췄어요. 작업은 서버에서 계속돼요.
      </p>
      <BaseButton variant="secondary" size="sm" @click="$emit('resume')">결과 다시 보기</BaseButton>
    </div>
    <div
      v-else
      :class="
        cn(
          'flex flex-wrap items-center gap-2.5 rounded-row py-3.5 pr-3.5 pl-4.5',
          TONE_CLASSES[view.tone],
        )
      "
    >
      <BaseSpinner v-if="view.busy" size="sm" label="AI 처리 중" />
      <BaseChip v-else :tone="CHIP_TONES[view.tone]">{{ view.chip }}</BaseChip>
      <p class="min-w-0 flex-auto text-sm font-semibold">{{ view.text }}</p>
      <BaseButton v-if="view.canRetry" variant="secondary" size="sm" @click="$emit('retry')">
        다시 시도
      </BaseButton>
      <BaseButton v-if="view.busy && cancelable" variant="ghost" size="sm" @click="cancel">
        그만 기다리기
      </BaseButton>
    </div>
    <AiWaitStages v-if="view?.busy && stages?.length" :stages="stages" />
    <p v-if="view?.busy && isSlow" class="text-xs text-ink-soft">
      오래 걸리고 있어요. 잠시만 더 기다려 주세요.
    </p>
    <p v-if="view?.busy && cancelable" class="text-xs text-ink-muted">
      결과는 완료되면 알림으로 알려 드려요.
    </p>
    <!-- 하단 안내는 [다시 시도] 버튼과 함께 보이고 함께 숨는다(canRetry). 429 문구는 위 띠에 그대로 남는다 -->
    <p v-if="view?.retry && view?.canRetry" class="text-xs text-ink-muted">
      <slot>AI 분석이 안 돼도 규칙 점수는 그대로 보여 드려요.</slot>
    </p>
  </div>
</template>
