<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { reviewBreakdown, reviewCount } from '@/api/coverLetter'
import AiStatus from '@/components/ai/AiStatus.vue'
import { AI_STAGES } from '@/utils/aiWaitStages'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseCopyButton from '@/components/common/BaseCopyButton.vue'
import BaseHighlightText from '@/components/common/BaseHighlightText.vue'
import {
  NO_SKIPS,
  skipClaim,
  skippedIndexes,
  type ClaimSkips,
} from '@/features/posting/coverClaimSkips'
import type { AiJobError, AiJobStatus } from '@/types/ai'
import type { CoverClaim, CoverSuggestion } from '@/types/cover'
import BaseCard from '@/components/common/BaseCard.vue'

// S-35 오른쪽 "첨삭 N건"(너비 360, N 은 근거 부족 + 제안 카드 수): 카드마다 "근거 부족" 칩 · 인용(노란 왼쪽 선) · 이유 · 버튼 둘(경험 보기 / 넘기기).
// 서버가 문장별로 짚어 준 claims 를 그대로 보여 주고, "넘기기"는 화면에서만 카드를 접는다.
// 문항별 고칠 제안(suggestions)은 "제안" 칩 카드로 이어 붙이고 "무시"는 같은 방식으로 화면에서만 접는다(새로고침하면 다시 보인다).
interface Props {
  claims: CoverClaim[]
  suggestions: CoverSuggestion[]
  status: AiJobStatus
  statusError: (AiJobError & { message: string }) | null
  blocking: string
  applyError?: string
  /** 이유·제안 글에서 굵게 할 중요 역량 이름 */
  terms: string[]
  /** useAiJob 의 stoppedWaiting. true 면 [결과 다시 보기]를 보인다 */
  resumable?: boolean
}

const props = defineProps<Props>()
defineEmits<{
  (e: 'retry'): void
  (e: 'cancel'): void
  (e: 'resume'): void
  (e: 'apply', suggestion: CoverSuggestion): void
}>()

// 넘긴 카드는 결과마다 따로 기억한다(다시 받으면 새 결과라 처음부터).
const skips = shallowRef<ClaimSkips<CoverClaim>>(NO_SKIPS)
const skipped = computed(() => skippedIndexes(skips.value, props.claims))
const dismissals = shallowRef<ClaimSkips<CoverSuggestion>>(NO_SKIPS)
const dismissed = computed(() => skippedIndexes(dismissals.value, props.suggestions))
const hasCards = computed(() => props.claims.length > 0 || props.suggestions.length > 0)
// 제목 건수는 화면에 보이는 카드(근거 부족 + 제안, 넘긴 것 제외)를 센다. 첨삭을 받기 전에는 건수를 쓰지 않는다.
const shownClaims = computed(() => props.claims.filter((_, i) => !skipped.value.includes(i)).length)
const shownSuggestions = computed(
  () => props.suggestions.filter((_, i) => !dismissed.value.includes(i)).length,
)
const total = computed(() => reviewCount(shownClaims.value, shownSuggestions.value))
const breakdown = computed(() => reviewBreakdown(shownClaims.value, shownSuggestions.value))
</script>

<template>
  <section class="flex w-full shrink-0 flex-col gap-3 lg:w-90" aria-label="첨삭">
    <h2 class="font-heading text-title-lg text-ink">
      {{ status === 'succeeded' ? `첨삭 ${total}건` : '첨삭' }}
    </h2>
    <p v-if="applyError" role="alert" class="text-sm text-red-700">{{ applyError }}</p>
    <p v-if="status === 'succeeded' && breakdown" class="text-xs text-text-muted">
      {{ breakdown }}
    </p>
    <p v-if="blocking" class="rounded-row bg-chip-neutral p-3 text-sm text-ink" role="alert">
      {{ blocking }}
    </p>
    <AiStatus
      v-else-if="(status !== 'idle' && status !== 'succeeded') || resumable"
      :status="status"
      :error="statusError"
      feature="COVER_REVIEW"
      :stages="AI_STAGES.coverReview"
      cancelable
      :resumable="resumable"
      @retry="$emit('retry')"
      @cancel="$emit('cancel')"
      @resume="$emit('resume')"
    >
      첨삭이 안 돼도 쓴 글은 그대로 남아 있어요.
    </AiStatus>
    <p v-else-if="status === 'idle'" class="text-sm text-text-muted">
      초안이나 내 글이 있으면 "첨삭 받기"로 문장마다 근거가 있는지 확인해 드려요.
    </p>
    <p v-else-if="!hasCards" class="text-sm text-text-muted">
      짚을 문장이 없어요. 글이 경험 기록과 잘 맞아요.
    </p>

    <template v-for="(claim, i) in claims" :key="i">
      <BaseCard
        as="article"
        padding="xs"
        gap="tight"
        v-if="!skipped.includes(i)"
        class="items-start"
      >
        <BaseChip tone="notice" shape="pill">근거 부족</BaseChip>
        <blockquote
          class="m-0 border-l-3 border-amber-400 pl-3 text-sm font-semibold break-words text-ink"
        >
          “{{ claim.quote }}”
        </blockquote>
        <p class="text-sm break-words text-ink">
          <BaseHighlightText :text="claim.reason" :terms="terms" />
        </p>
        <div class="flex items-center gap-3">
          <BaseButton
            v-if="claim.experiences.length"
            variant="secondary"
            size="sm"
            :to="{ name: 'ExperienceDetail', params: { id: claim.experiences[0].id } }"
          >
            경험 보기
          </BaseButton>
          <BaseButton v-else variant="secondary" size="sm" :to="{ name: 'ExperienceNew' }">
            경험 기록하기
          </BaseButton>
          <BaseButton variant="ghost" size="sm" @click="skips = skipClaim(skips, claims, i)"
            >넘기기</BaseButton
          >
        </div>
      </BaseCard>
    </template>

    <template v-for="(suggestion, i) in suggestions" :key="`s${i}`">
      <BaseCard
        as="article"
        padding="xs"
        gap="tight"
        v-if="!dismissed.includes(i)"
        class="items-start"
      >
        <BaseChip tone="primary" shape="pill">제안</BaseChip>
        <blockquote
          v-if="suggestion.quote"
          class="m-0 border-l-3 border-amber-400 pl-3 text-sm break-words text-ink"
        >
          {{ suggestion.quote }}
        </blockquote>
        <p class="text-sm break-words text-ink">
          <BaseHighlightText :text="suggestion.text" :terms="terms" />
        </p>
        <div class="flex items-center gap-3">
          <BaseButton
            v-if="suggestion.quote"
            variant="secondary"
            size="sm"
            @click="$emit('apply', suggestion)"
            >반영하기</BaseButton
          >
          <BaseCopyButton :text="suggestion.text" :aria-label="`제안 ${i + 1} 복사`" />
          <BaseButton
            variant="ghost"
            size="sm"
            @click="dismissals = skipClaim(dismissals, suggestions, i)"
          >
            무시
          </BaseButton>
        </div>
      </BaseCard>
    </template>
  </section>
</template>
