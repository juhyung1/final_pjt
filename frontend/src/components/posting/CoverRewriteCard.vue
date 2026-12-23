<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { countChars } from '@/features/posting/coverReviewFlow'
import type { CoverRewriteAnswer } from '@/types/cover'

// 보완 답변을 넣어 다시 쓴 글: 화면 너비를 다 써서 내 글과 나란히(좁은 화면은 위아래, 다시 쓴 글 먼저) 보여 준다.
// 확인한 뒤 "이 글로 바꾸기"를 눌러야 내 글이 바뀐다.
interface Props {
  question: string
  text: string
  answer: CoverRewriteAnswer
}

const { question, text, answer } = defineProps<Props>()
defineEmits<{ (e: 'accept'): void; (e: 'dismiss'): void }>()

// 아래쪽에서 답을 적고 요청했으면 결과가 화면 위에 가려진다. 보이지 않을 때만 끌어온다.
const heading = useTemplateRef<HTMLElement>('heading')
onMounted(() => {
  const el = heading.value
  if (!el) return
  el.focus({ preventScroll: true })
  const { top } = el.getBoundingClientRect()
  if (top < 0 || top > window.innerHeight / 2) el.scrollIntoView({ block: 'start' })
})
</script>

<template>
  <BaseCard gap="md" as="section" aria-label="다시 쓴 글 확인">
    <h2
      ref="heading"
      tabindex="-1"
      class="scroll-mt-28 text-title-sm font-semibold break-words text-ink outline-none"
    >
      {{ question }}
    </h2>
    <div class="grid gap-6 border-t border-line-soft pt-4 md:grid-cols-2">
      <section class="flex min-w-0 flex-col gap-2 max-md:order-last" aria-label="지금 내 글">
        <h3 class="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
          지금 내 글 <span>{{ countChars(text).withSpaces }}자</span>
        </h3>
        <p class="text-body-md leading-loose break-words whitespace-pre-wrap text-ink-soft">
          {{ text }}
        </p>
      </section>
      <section class="flex min-w-0 flex-col gap-2" aria-label="다시 쓴 글">
        <h3 class="flex items-baseline justify-between gap-2 text-xs text-primary-600">
          다시 쓴 글
          <span class="text-ink-muted">{{ answer.charCount }} / {{ answer.limit }}자</span>
        </h3>
        <p class="text-body-md leading-loose break-words whitespace-pre-wrap text-ink">
          {{ answer.text }}
        </p>
      </section>
    </div>
    <p v-if="answer.isTrimmed" class="text-xs text-warning-600">
      내 글과 답변에 없는 숫자가 들어간 문장은 뺐어요.
    </p>
    <p v-if="answer.unsupportedSkills.length" class="text-xs text-warning-600">
      내 글과 답변, 경험에 없는 기술이 들어갔어요: {{ answer.unsupportedSkills.join(', ') }}
    </p>
    <p v-if="answer.overBy" class="text-xs text-danger-600">
      제한보다 {{ answer.overBy }}자 넘었어요. 바꾼 뒤 줄여 주세요.
    </p>
    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-4">
      <p class="min-w-0 text-xs text-ink-muted">
        AI가 쓴 글이라 사실과 다른 곳이 없는지 읽어 보세요. 바꿔도 처음 글로 되돌릴 수 있어요.
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <BaseButton variant="ghost" size="sm" @click="$emit('dismiss')"
          >내 글 그대로 두기</BaseButton
        >
        <BaseButton size="sm" @click="$emit('accept')">이 글로 바꾸기</BaseButton>
      </div>
    </div>
  </BaseCard>
</template>
