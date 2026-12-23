<script setup lang="ts">
import { computed, useId } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import type { CoverView } from '@/features/posting/composables/useCoverReviewFlow'
import { countChars, isOverLimit } from '@/features/posting/coverReviewFlow'
import { cn } from '@/utils/cn'

// 글 아래 줄: 왼쪽은 글자 수와 "첨삭 보기 / 처음과 비교", 오른쪽은 쓰는 동안 복사·첨삭 받기, 첨삭 뒤에는 직접 고치기·복사·최종본 저장.
interface Props {
  text: string
  limit: number
  view: CoverView
  isReviewed: boolean
  isBusy: boolean
  isReviewing: boolean
  copied: '' | 'done' | 'failed'
  saving: boolean
  /** 최종본으로 저장한 뒤 바뀐 것이 없다. 이때는 최종본 저장이 눌리지 않는다 */
  finalSaved: boolean
}

const { text, limit } = defineProps<Props>()
defineEmits<{
  (e: 'show', view: CoverView): void
  (e: 'edit'): void
  (e: 'copy'): void
  (e: 'review'): void
  (e: 'save-final'): void
}>()

const reasonId = useId()
const count = computed(() => countChars(text))
const isOver = computed(() => isOverLimit(text, limit))
const VIEWS: { view: CoverView; label: string }[] = [
  { view: 'review', label: '첨삭 보기' },
  { view: 'compare', label: '처음과 비교' },
]
</script>

<template>
  <footer class="flex flex-col gap-2 border-t border-line-soft pt-4">
    <!-- 휴대폰에서는 늘 두 줄로 둔다. 한 줄에 들어갈 듯 말 듯한 폭이라 글자 수가 바뀔 때 버튼 줄이 오르내린다 -->
    <div class="flex items-start justify-between gap-x-5 gap-y-3 max-sm:flex-col sm:flex-wrap">
      <div class="flex min-h-8 flex-wrap items-center gap-x-5 gap-y-1">
        <p :class="cn('text-xs text-ink-muted', isOver && 'font-semibold text-danger-600')">
          {{ count.withSpaces }} / {{ limit }}자 · 공백 제외 {{ count.withoutSpaces }}자
        </p>
        <div v-if="isReviewed" class="flex gap-4" role="group" aria-label="글 보기 방식">
          <button
            v-for="v in VIEWS"
            :key="v.view"
            type="button"
            :aria-pressed="view === v.view"
            :class="
              cn(
                'min-h-8 text-label font-semibold',
                view === v.view ? 'text-primary-600' : 'text-ink-muted hover:text-ink',
              )
            "
            @click="$emit('show', v.view)"
          >
            {{ v.label }}
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-start gap-2">
        <BaseButton
          v-if="view !== 'write'"
          variant="ghost"
          size="sm"
          :disabled="saving"
          @click="$emit('edit')"
          >직접 고치기</BaseButton
        >
        <BaseButton variant="ghost" size="sm" :disabled="!text" @click="$emit('copy')">
          {{
            copied === 'done' ? '복사했어요' : copied === 'failed' ? '직접 복사해 주세요' : '복사'
          }}
        </BaseButton>
        <BaseButton
          v-if="view === 'write'"
          size="sm"
          :loading="isReviewing"
          loading-text="첨삭 중"
          :disabled="isBusy || !text.trim()"
          :aria-describedby="text.trim() ? undefined : reasonId"
          @click="$emit('review')"
          >첨삭 받기</BaseButton
        >
        <BaseButton
          v-else
          size="sm"
          :disabled="finalSaved"
          :loading="saving"
          loading-text="저장 중"
          @click="$emit('save-final')"
          >최종본 저장</BaseButton
        >
      </div>
    </div>
    <p v-if="isOver" role="alert" class="text-xs text-danger-600">
      제한보다 {{ count.withSpaces - limit }}자 넘었어요. 줄인 뒤 제출해 주세요.
    </p>
    <!-- 글을 쓰면 사라지는 이유 글은 고정 높이 줄에 둔다(버튼과 아래가 밀리지 않게) -->
    <p v-if="view === 'write'" :id="reasonId" class="min-h-5 text-right text-xs text-ink-muted">
      {{ text.trim() ? '' : '첨삭할 글을 먼저 써 주세요' }}
    </p>
  </footer>
</template>
