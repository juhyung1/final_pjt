<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseHighlightText from '@/components/common/BaseHighlightText.vue'
import type { ReviewItem } from '@/features/posting/coverReviewFlow'
import { cn } from '@/utils/cn'

// 첨삭 카드 하나. 고칠 제안은 "지금 → 바꾸면"과 적용·무시, 근거 부족은 이유와 경험 보기(또는 기록하기)·넘기기.
interface Props {
  item: ReviewItem
  /** 지금 글에 이 문장이 남아 있는지. 없으면 적용할 수 없다 */
  isPlaced: boolean
  message: string
  terms: string[]
}

const { item, isPlaced, message, terms } = defineProps<Props>()
defineEmits<{ (e: 'apply'): void; (e: 'dismiss'): void }>()

const isSuggestion = computed(() => item.kind === 'suggestion')
const notice = computed(() => {
  if (message || isPlaced) return message
  if (!item.quote) return '바꿀 문장을 짚지 않은 제안이라 "직접 고치기"로 반영해 주세요.'
  return isSuggestion.value
    ? '본문이 바뀌어서 적용할 수 없어요.'
    : '본문이 바뀌어서 이 문장이 지금 글에 없어요.'
})
</script>

<template>
  <div class="flex flex-col gap-3">
    <template v-if="isSuggestion">
      <div v-if="item.quote" class="flex flex-col gap-1">
        <h3 class="text-xs text-ink-muted">지금</h3>
        <p class="text-sm break-words text-ink-soft line-through">{{ item.quote }}</p>
      </div>
      <div class="flex flex-col gap-1">
        <h3 class="text-xs text-primary-600">{{ item.quote ? '바꾸면' : '고칠 제안' }}</h3>
        <p class="text-sm break-words whitespace-pre-wrap text-ink">{{ item.replacement }}</p>
      </div>
    </template>
    <template v-else>
      <div class="flex flex-col gap-1">
        <h3 class="text-xs text-warning-600">근거 부족</h3>
        <p class="text-sm font-semibold break-words text-ink">{{ item.quote }}</p>
      </div>
      <p class="text-sm break-words text-ink-soft">
        <BaseHighlightText :text="item.reason" :terms="terms" />
      </p>
    </template>

    <p v-if="notice" :class="cn('text-xs', item.quote ? 'text-danger-ink' : 'text-ink-muted')">
      {{ notice }}
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <BaseButton
        v-if="isSuggestion && isPlaced"
        size="sm"
        :disabled="!!message"
        @click="$emit('apply')"
        >적용</BaseButton
      >
      <BaseButton
        v-else-if="!isSuggestion && item.experiences[0]"
        variant="secondary"
        size="sm"
        :to="{ name: 'ExperienceDetail', params: { id: item.experiences[0].id } }"
        >경험 보기</BaseButton
      >
      <BaseButton
        v-else-if="!isSuggestion"
        variant="secondary"
        size="sm"
        :to="{ name: 'ExperienceNew' }"
        >경험 기록하기</BaseButton
      >
      <BaseButton
        :variant="isSuggestion && !isPlaced ? 'secondary' : 'ghost'"
        size="sm"
        @click="$emit('dismiss')"
        >{{ isSuggestion ? '무시' : '넘기기' }}</BaseButton
      >
    </div>
  </div>
</template>
