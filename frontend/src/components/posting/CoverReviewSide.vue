<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import CoverMarkStep from '@/components/posting/CoverMarkStep.vue'
import CoverQuestionStep from '@/components/posting/CoverQuestionStep.vue'
import type { useCoverGuide } from '@/features/posting/composables/useCoverGuide'
import type { useCoverReviewFlow } from '@/features/posting/composables/useCoverReviewFlow'

// 첨삭을 받은 뒤의 오른쪽 칸: 지금 할 일 하나만 보인다(보완 질문 하나 또는 짚은 문장 하나). 길어지지 않게 나머지는 글 아래에 가로로 둔다.
interface Props {
  guide: ReturnType<typeof useCoverGuide>
  flow: ReturnType<typeof useCoverReviewFlow>
  /** 이유 글에서 굵게 할 중요 역량 이름 */
  terms: string[]
}

const { guide, flow, terms } = defineProps<Props>()
const { checks, lacking, isReplaced } = guide
const { counts } = flow

type Tab = 'question' | 'mark'
const picked = ref<Tab>('question')
const tabs = computed(() => [
  ...(lacking.value.length
    ? [{ value: 'question' as Tab, label: `보완 질문 ${lacking.value.length}` }]
    : []),
  ...(counts.value.total
    ? [{ value: 'mark' as Tab, label: `짚은 문장 ${counts.value.left}` }]
    : []),
])
const tab = computed({
  get: () => tabs.value.find((t) => t.value === picked.value)?.value ?? tabs.value[0]?.value,
  set: (value) => value && (picked.value = value),
})

const root = useTemplateRef<HTMLElement>('root')
const question = useTemplateRef<{ open: (key: string) => void }>('question')
defineExpose({
  /** 글의 구조에서 고른 항목의 질문을 연다 */
  async openQuestion(key: string) {
    picked.value = 'question'
    await nextTick()
    question.value?.open(key)
  },
  /** 형광펜을 누른 문장의 카드를 보인다 */
  async reveal() {
    picked.value = 'mark'
    await nextTick()
    root.value?.scrollIntoView({ block: 'nearest' })
  },
})
</script>

<template>
  <div ref="root">
    <BaseCard v-if="isReplaced" padding="md">
      <h2 class="text-title-sm font-semibold text-ink" role="status">답변을 넣은 글로 바꿨어요</h2>
      <p class="text-sm text-ink-soft">첨삭을 다시 받으면 바뀐 글의 구조를 확인할 수 있어요.</p>
      <BaseButton variant="secondary" size="sm" @click="guide.reviewAgain"
        >다시 첨삭 받기</BaseButton
      >
    </BaseCard>
    <BaseCard v-else-if="tab" padding="md" gap="md">
      <BaseToggleGroup
        v-if="tabs.length > 1"
        v-model="tab"
        :options="tabs"
        label="첨삭 내용"
        size="sm"
      />
      <CoverQuestionStep v-if="tab === 'question'" ref="question" :guide="guide" />
      <CoverMarkStep v-else :flow="flow" :terms="terms" />
    </BaseCard>
    <BaseCard v-else padding="md" gap="tight">
      <h2 class="text-title-sm font-semibold text-ink" role="status">
        {{ checks.length ? '필요한 내용이 모두 있어요' : '짚을 문장이 없어요' }}
      </h2>
      <p class="text-sm text-ink-muted">글이 경험 기록과 잘 맞아요.</p>
    </BaseCard>
  </div>
</template>
