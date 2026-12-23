<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { MAX_QUESTION_CHARS, ungroundedNote } from '@/api/coverLetter'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import CoverCompare from '@/components/posting/CoverCompare.vue'
import CoverJobStatus from '@/components/posting/CoverJobStatus.vue'
import CoverMarkedText from '@/components/posting/CoverMarkedText.vue'
import CoverPaperFoot from '@/components/posting/CoverPaperFoot.vue'
import type {
  CoverView,
  useCoverReviewFlow,
} from '@/features/posting/composables/useCoverReviewFlow'
import type { useCoverWorkspace } from '@/features/posting/composables/useCoverWorkspace'
import { AI_INPUT_NOTICE } from '@/utils/aiInputNotice'
import { submitOnShortcut } from '@/utils/formShortcut'

// 자소서 글 한 장: 문항과 글. 같은 자리에서 쓰기 · 형광펜(첨삭 보기) · 처음과 비교를 바꿔 보여 준다.
interface Props {
  work: ReturnType<typeof useCoverWorkspace>
  flow: ReturnType<typeof useCoverReviewFlow>
  view: CoverView
  isBusy: boolean
}

const { work, flow, view, isBusy } = defineProps<Props>()
defineEmits<{ (e: 'mark', id: string): void; (e: 'save-final'): void }>()
const { question, text, limit, formError, isReviewed, unsupportedSkills } = work
const claimCount = computed(() => work.claims.value.length)

const root = useTemplateRef<HTMLElement>('root')
/** 쓰기로 바꾸고 고칠 칸에 초점을 둔다. */
async function edit(field: 'question' | 'text') {
  flow.show('write')
  await nextTick()
  root.value?.querySelector<HTMLElement>(`[data-cover="${field}"]`)?.focus()
}
</script>

<template>
  <div ref="root" class="min-w-0 lg:flex-1">
    <BaseCard gap="md" aria-label="초안">
      <!-- 문항에서 Ctrl+Enter 를 누르면 초안을 만든다 -->
      <form v-if="view === 'write'" novalidate @submit.prevent="!isBusy && work.requestDraft()">
        <BaseTextarea
          v-model="question"
          plain
          class="font-semibold"
          data-cover="question"
          label="문항"
          rows="2"
          placeholder="지원 동기와 직무 역량을 구체적인 경험과 함께 작성해 주세요."
          :counter="MAX_QUESTION_CHARS"
          :error="formError"
          :disabled="isBusy"
          @keydown="submitOnShortcut"
        />
      </form>
      <div v-else class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 class="min-w-0 text-title-sm font-semibold break-words text-ink">{{ question }}</h2>
        <BaseTextButton tone="muted" size="sm" @click="edit('question')"
          >문항 고치기</BaseTextButton
        >
      </div>

      <div class="flex flex-col gap-4 border-t border-line-soft pt-4">
        <CoverJobStatus :work="work" kind="draft" />
        <template v-if="view === 'write'">
          <p v-if="isReviewed" class="text-xs text-warning-600" role="note">
            글을 고치면 지금 첨삭은 지워져요. 다 고친 뒤 다시 첨삭을 받아 주세요.
          </p>
          <BaseTextarea
            v-model="text"
            plain
            class="min-h-64 leading-loose"
            data-cover="text"
            aria-label="초안 글"
            :hint="AI_INPUT_NOTICE"
            rows="10"
            placeholder="여기에 바로 쓰거나, 'AI로 초안 만들기'로 시작해요. 써 둔 글을 붙여 넣고 첨삭만 받을 수도 있어요."
            :disabled="isBusy"
          />
        </template>
        <template v-else>
          <p v-if="formError" role="alert" class="text-sm text-danger-ink">{{ formError }}</p>
          <CoverMarkedText
            v-if="view === 'review'"
            :segments="flow.segments.value"
            :active-id="flow.current.value?.id ?? null"
            @open="$emit('mark', $event)"
          />
          <CoverCompare v-else :text="text" :flow="flow" />
        </template>

        <p v-if="work.hasUngrounded.value && view !== 'compare'" class="text-xs text-warning-600">
          {{ ungroundedNote(isReviewed, claimCount) }}
          <template v-if="unsupportedSkills.length">
            경험 기록에 없는 기술: {{ unsupportedSkills.join(', ') }}. 배우겠다는 계획으로 쓴
            문장이면 그대로 둬도 돼요.
          </template>
        </p>
      </div>

      <CoverPaperFoot
        :text="text"
        :limit="limit"
        :view="view"
        :is-reviewed="isReviewed"
        :is-busy="isBusy"
        :is-reviewing="['pending', 'running'].includes(work.reviewJob.value.status.value)"
        :copied="work.copied.value"
        :saving="work.saved.saving.value"
        :final-saved="work.saved.isFinalSaved.value"
        @show="flow.show"
        @edit="edit('text')"
        @copy="work.copy"
        @review="work.requestReview()"
        @save-final="$emit('save-final')"
      />
    </BaseCard>
  </div>
</template>
