<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { MAX_ANSWER_CHARS } from '@/api/coverLetter'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { useCoverGuide } from '@/features/posting/composables/useCoverGuide'

// 보완 질문: 모자란 항목의 질문을 하나씩 묻고(이전·다음), 답을 넣어 다시 쓰기를 요청한다.
interface Props {
  guide: ReturnType<typeof useCoverGuide>
}

const { guide } = defineProps<Props>()
const { lacking, current, position, answers, filled, isRewriting } = guide
const answer = computed({
  get: () => (current.value ? (answers.value[current.value.key] ?? '') : ''),
  set: (value) => current.value && guide.setAnswer(current.value.key, value),
})

// 질문을 옮기면 바로 답할 수 있게 답변 칸에 초점을 둔다.
const box = useTemplateRef<HTMLElement>('box')
async function open(key: string | undefined) {
  if (!key) return
  guide.open(key)
  await nextTick()
  box.value?.querySelector('textarea')?.focus()
}
const step = (by: 1 | -1) => open(lacking.value[position.value - 1 + by]?.key)
defineExpose({ open })
</script>

<template>
  <div v-if="current" ref="box" class="flex flex-col gap-3">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-semibold text-ink">{{ current.label }}</h3>
      <span class="text-xs text-ink-muted">질문 {{ position }} / {{ lacking.length }}</span>
    </div>
    <p v-if="current.comment" class="text-sm break-words text-ink-soft">{{ current.comment }}</p>
    <BaseTextarea
      :key="current.key"
      v-model="answer"
      :label="current.question"
      rows="4"
      :maxlength="MAX_ANSWER_CHARS"
      :placeholder="current.hint || '기억나는 사실만 짧게 적어요'"
      :disabled="isRewriting"
    />
    <div v-if="lacking.length > 1" class="flex items-center justify-between">
      <BaseTextButton
        tone="muted"
        size="sm"
        class="disabled:invisible"
        aria-label="이전 질문"
        :disabled="position === 1"
        @click="step(-1)"
        >← 이전</BaseTextButton
      >
      <BaseTextButton
        size="sm"
        class="disabled:invisible"
        aria-label="다음 질문"
        :disabled="position === lacking.length"
        @click="step(1)"
        >다음 →</BaseTextButton
      >
    </div>
    <BaseButton
      :disabled="filled.length === 0"
      :loading="isRewriting"
      loading-text="다시 쓰는 중"
      @click="guide.rewrite"
      >{{
        filled.length ? `답변 ${filled.length}개를 넣어 다시 쓰기` : '답변을 넣어 다시 쓰기'
      }}</BaseButton
    >
  </div>
</template>
