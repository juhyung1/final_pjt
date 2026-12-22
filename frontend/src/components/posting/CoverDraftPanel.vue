<script setup lang="ts">
import { useId } from 'vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import { AI_STAGES } from '@/utils/aiWaitStages'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import { AI_INPUT_NOTICE } from '@/utils/aiInputNotice'
import type { AiJobError, AiJobStatus } from '@/types/ai'
import { cn } from '@/utils/cn'
import BaseCard from '@/components/common/BaseCard.vue'
import { ungroundedNote } from '@/api/coverLetter'

// S-35 가운데 초안 카드(너비 452, 안쪽 24): 제목 "초안" + 글자 수("642 / 1000자") · 글(고쳐 쓸 수 있다) · 첨삭 받기 · 다시 만들기 · 복사.
// 초안을 만드는 동안은 AiStatus 띠(대기 칩 + "AI가 분석하는 중이에요")를 보여 준다. 직접 쓴 글을 붙여 넣고 첨삭만 받을 수도 있다.
interface Props {
  limit: number
  status: AiJobStatus
  statusError: (AiJobError & { message: string }) | null
  blocking: string
  isBusy: boolean
  reviewBusy: boolean
  hasDraft: boolean
  hasUngrounded: boolean
  /** 첨삭을 받은 뒤인지, 그때 근거 부족으로 짚은 문장 수(경고 문구가 첨삭 결과와 어긋나 보이지 않게 한다) */
  reviewDone?: boolean
  claimCount?: number
  unsupportedSkills: string[]
  copied: '' | 'done' | 'failed'
  error: string
  /** useAiJob 의 stoppedWaiting. true 면 [결과 다시 보기]를 보인다 */
  resumable?: boolean
}

const props = defineProps<Props>()
defineEmits<{
  (e: 'review'): void
  (e: 'retry'): void
  (e: 'cancel'): void
  (e: 'resume'): void
  (e: 'copy'): void
  (e: 'regenerate'): void
}>()
const text = defineModel<string>('text', { required: true })
const reasonId = useId()
</script>

<template>
  <BaseCard class="min-w-0 flex-1 self-start" aria-label="초안">
    <header class="flex items-baseline justify-between gap-3">
      <h2 class="font-heading text-title-lg text-ink">초안</h2>
      <span
        :class="
          cn(
            'text-xs text-text-muted',
            text.length > props.limit && 'font-semibold text-danger-600',
          )
        "
      >
        {{ text.length }} / {{ limit }}자
      </span>
    </header>

    <p v-if="blocking" class="rounded-row bg-chip-neutral p-3 text-sm text-ink" role="alert">
      {{ blocking }}
      <RouterLink class="text-primary-600" :to="{ name: 'ExperienceNew' }"
        >경험 기록하기</RouterLink
      >
    </p>
    <AiStatus
      v-else-if="(status !== 'idle' && status !== 'succeeded') || resumable"
      :status="status"
      :error="statusError"
      feature="COVER_DRAFT"
      :stages="AI_STAGES.coverReview"
      cancelable
      :resumable="resumable"
      @retry="$emit('retry')"
      @cancel="$emit('cancel')"
      @resume="$emit('resume')"
    >
      자소서 도우미가 안 돼도 공고와 내 경험 기록은 그대로 볼 수 있어요.
    </AiStatus>

    <BaseTextarea
      v-model="text"
      aria-label="초안 글"
      :hint="AI_INPUT_NOTICE"
      rows="10"
      placeholder="초안 만들기를 누르면 여기에 초안이 나와요. 직접 쓴 글을 붙여 넣고 첨삭만 받을 수도 있어요."
      :error="error"
      :disabled="isBusy"
    />
    <p v-if="hasUngrounded" class="text-xs text-warning-600">
      {{ ungroundedNote(reviewDone ?? false, claimCount ?? 0) }}
      <template v-if="unsupportedSkills.length">
        경험 기록에 없는 기술: {{ unsupportedSkills.join(', ') }}. 배우겠다는 계획으로 쓴 문장이면
        그대로 둬도 돼요.
      </template>
    </p>

    <div class="flex flex-col gap-1">
      <div class="flex flex-wrap items-center gap-2">
        <BaseButton
          :loading="reviewBusy"
          loading-text="첨삭 중…"
          :disabled="isBusy || !text.trim()"
          :aria-describedby="text.trim() ? undefined : reasonId"
          @click="$emit('review')"
          >첨삭 받기</BaseButton
        >
        <BaseButton variant="secondary" :disabled="isBusy || !hasDraft" @click="$emit('regenerate')">
          다시 만들기
        </BaseButton>
        <BaseButton variant="ghost" :disabled="!text" @click="$emit('copy')">
          {{ copied === 'done' ? '복사했어요' : copied === 'failed' ? '직접 복사해 주세요' : '복사' }}
        </BaseButton>
      </div>
      <!-- 이유 글을 버튼 줄 밖 고정 높이 줄에 둔다: 글을 쓰면 사라지는데 버튼 아래에 붙이면 줄 바꿈이 바뀌고 아래가 당겨진다. -->
      <p :id="reasonId" class="min-h-5 text-xs text-text-muted">
        {{ text.trim() ? '' : '첨삭할 글을 먼저 써 주세요' }}
      </p>
    </div>
  </BaseCard>
</template>
