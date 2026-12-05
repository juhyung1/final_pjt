<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CoverDraft, CoverDraftAnswer } from '@/types/cover'
import type { HelperRef } from '@/types/posting'
import { cn } from '@/utils/cn'
import ExperienceLinkChips from './ExperienceLinkChips.vue'

// S-35 초안 결과: 문항마다 문단과 근거 경험·답하는 공고 요구. 경험 근거가 없는 문단은 확인하라는 안내를 붙인다.
interface Props {
  draft: CoverDraft
  requirements: HelperRef[]
  isBusy: boolean
  /** 복사한 답변 번호. -1 은 없음, -2 는 클립보드를 못 쓴 것. */
  copied: number
}

defineProps<Props>()
defineEmits<{
  (e: 'copy', answer: CoverDraftAnswer, index: number): void
  (e: 'move-to-review'): void
  (e: 'retry'): void
}>()

const REFS = 'flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-muted'
</script>

<template>
  <BaseCard v-for="(a, i) in draft.answers" :key="a.no" :title="`문항 ${a.no}`">
    <div class="flex min-w-0 flex-col gap-3">
      <p class="font-semibold break-words text-ink">{{ a.question }}</p>
      <p
        :class="cn('text-caption text-ink-muted', a.overBy > 0 && 'font-semibold text-danger-ink')"
      >
        {{ a.charCount }} / {{ a.limit }}자
        <span v-if="a.overBy > 0"> · 한도보다 {{ a.overBy }}자 많아요. 줄여서 쓰세요.</span>
      </p>
      <div
        v-for="(p, j) in a.paragraphs"
        :key="j"
        :class="cn('border-l-3 pl-3', p.grounded ? 'border-primary-soft' : 'border-notice-ink')"
      >
        <p class="break-words whitespace-pre-wrap text-ink">{{ p.text }}</p>
        <p v-if="p.grounded" :class="cn(REFS, 'mt-1')">
          근거 경험:
          <ExperienceLinkChips :items="p.experiences" />
        </p>
        <p v-else :class="cn(REFS, 'mt-1 text-ink-soft')">
          경험 근거가 없는 문단이에요. 사실을 주장하는 내용이 들어가지 않았는지 확인하고, 내
          경험으로 고쳐 쓰세요.
        </p>
        <p v-if="p.requirements.length" :class="cn(REFS, 'mt-1')">
          답하는 공고 요구:
          <BaseChip v-for="r in p.requirements" :key="r.id" tone="neutral">{{ r.name }}</BaseChip>
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <BaseButton size="sm" variant="secondary" @click="$emit('copy', a, i)">복사</BaseButton>
        <span v-if="copied === i" :class="REFS" role="status">복사했어요.</span>
        <span v-else-if="copied === -2" :class="REFS" role="status">
          복사하지 못했어요. 글을 직접 골라 복사해 주세요.
        </span>
      </div>
    </div>
  </BaseCard>

  <BaseCard v-if="requirements.length" title="초안이 다룬 공고 요구">
    <p :class="REFS">
      <BaseChip v-for="r in requirements" :key="r.id" tone="neutral">{{ r.name }}</BaseChip>
    </p>
  </BaseCard>

  <p class="text-body-sm text-ink-muted">
    AI가 쓴 초안이에요. 근거로 보인 경험과 공고 요구는 서버가 확인했고, 입력에 없는 숫자는 쓰지
    않도록 걸렀어요. 그래도 내 경험과 맞는지 직접 확인하고 고쳐 쓰세요. 고친 글은 저장되지 않아요.
  </p>
  <div class="flex flex-wrap items-center gap-2">
    <BaseButton variant="secondary" @click="$emit('move-to-review')">이 초안 첨삭받기</BaseButton>
    <BaseButton variant="secondary" :disabled="isBusy" @click="$emit('retry')"
      >다시 만들기</BaseButton
    >
  </div>
</template>
