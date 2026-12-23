<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { CoverRewriteAnswer } from '@/types/cover'

// 보완 답변을 넣어 다시 쓴 글. 확인한 뒤 "이 글로 바꾸기"를 눌러야 내 글이 바뀐다.
interface Props {
  answer: CoverRewriteAnswer
}

const { answer } = defineProps<Props>()
defineEmits<{ (e: 'accept'): void; (e: 'dismiss'): void }>()
</script>

<template>
  <BaseCard padding="md" as="section" aria-label="다시 쓴 글">
    <header class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-title-sm font-semibold text-ink" role="status">다시 쓴 글</h2>
      <span class="text-xs text-ink-muted">{{ answer.charCount }} / {{ answer.limit }}자</span>
    </header>
    <p
      class="max-h-96 overflow-y-auto text-sm leading-relaxed break-words whitespace-pre-wrap text-ink"
      tabindex="0"
      aria-label="다시 쓴 글 내용"
    >
      {{ answer.text }}
    </p>
    <p v-if="answer.isTrimmed" class="text-xs text-warning-600">
      내 글과 답변에 없는 숫자가 들어간 문장은 뺐어요.
    </p>
    <p v-if="answer.unsupportedSkills.length" class="text-xs text-warning-600">
      내 글과 답변, 경험에 없는 기술이 들어갔어요: {{ answer.unsupportedSkills.join(', ') }}
    </p>
    <p v-if="answer.overBy" class="text-xs text-danger-600">
      제한보다 {{ answer.overBy }}자 넘었어요. 바꾼 뒤 줄여 주세요.
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <BaseButton size="sm" @click="$emit('accept')">이 글로 바꾸기</BaseButton>
      <BaseButton variant="ghost" size="sm" @click="$emit('dismiss')">내 글 그대로 두기</BaseButton>
    </div>
    <p class="text-xs text-ink-muted">
      AI가 쓴 글이라 사실과 다른 곳이 없는지 읽어 보세요. 바꿔도 처음 글로 되돌릴 수 있어요.
    </p>
  </BaseCard>
</template>
