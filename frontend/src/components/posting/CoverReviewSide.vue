<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { REQUIREMENT_TYPES } from '@/api/postings'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import CoverReviewCard from '@/components/posting/CoverReviewCard.vue'
import type { useCoverReviewFlow } from '@/features/posting/composables/useCoverReviewFlow'
import { missingInText } from '@/features/posting/coverReviewFlow'
import type { CoverMissing } from '@/types/cover'

// 첨삭을 받은 뒤의 오른쪽 칸: 남은 건수 막대, 짚은 것을 하나씩 보는 카드(이전·다음), 공고 요구 중 글에 없는 것.
interface Props {
  flow: ReturnType<typeof useCoverReviewFlow>
  text: string
  missing: CoverMissing[]
  /** 이유 글에서 굵게 할 중요 역량 이름 */
  terms: string[]
  /** 글의 구조 진단이 따로 보이는지. 이때는 짚은 문장이 없어도 "잘 맞아요"라고 말하지 않는다 */
  hasGuide: boolean
  /** 다시 쓴 글로 바꿨는지. 짚은 문장은 바꾸기 전 글의 것이라 숨긴다 */
  isReplaced: boolean
}

const { flow, text, missing, terms, hasGuide, isReplaced } = defineProps<Props>()
const { counts, current, position } = flow
const lacking = computed(() => missingInText(missing, text))
const bars = computed(() => [
  { name: '확인함', count: counts.value.done, color: 'bg-success-600' },
  { name: '고칠 제안', count: counts.value.suggestion, color: 'bg-primary-600' },
  { name: '근거 부족', count: counts.value.claim, color: 'bg-amber-400' },
])
const typeLabel = (type: string) => REQUIREMENT_TYPES.find((t) => t.value === type)?.label ?? ''

// 처리하면 누른 버튼이 사라질 수 있어 초점을 카드 자리에 둔다.
const box = useTemplateRef<HTMLElement>('box')
async function settle(run: () => void) {
  run()
  await nextTick()
  if (!flow.message.value) box.value?.focus({ preventScroll: true })
}
defineExpose({ reveal: () => box.value?.scrollIntoView({ block: 'nearest' }) })
</script>

<template>
  <BaseCard v-if="!isReplaced && (counts.total || !hasGuide)" padding="md" gap="tight">
    <h2 class="text-title-sm font-semibold text-ink" role="status">
      {{ counts.total ? `첨삭 ${counts.total}건 중 ${counts.left}건 남음` : '짚을 문장이 없어요' }}
    </h2>
    <template v-if="counts.total">
      <!-- 수는 아래 글이 전하므로 막대는 장식이다 -->
      <div class="flex h-2 gap-0.5" aria-hidden="true">
        <span
          v-for="bar in bars.filter((b) => b.count)"
          :key="bar.name"
          :class="['rounded-sm', bar.color]"
          :style="{ flexGrow: bar.count }"
        />
      </div>
      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        <li v-for="bar in bars" :key="bar.name" class="inline-flex items-center gap-1.5">
          <span :class="['size-2 rounded-full', bar.color]" aria-hidden="true" />{{ bar.name }}
          <b class="text-ink">{{ bar.count }}</b>
        </li>
      </ul>
    </template>
    <p v-else class="text-sm text-ink-muted">글이 경험 기록과 잘 맞아요.</p>
  </BaseCard>

  <div
    v-if="counts.total && !isReplaced"
    ref="box"
    tabindex="-1"
    class="outline-none"
    aria-live="polite"
  >
    <BaseCard padding="md">
      <template v-if="current">
        <CoverReviewCard
          :item="current"
          :is-placed="flow.isPlaced.value"
          :message="flow.message.value"
          :terms="terms"
          @apply="settle(flow.apply)"
          @dismiss="settle(flow.dismiss)"
        />
        <div v-if="counts.left > 1" class="flex items-center justify-between">
          <BaseTextButton tone="muted" size="sm" @click="flow.move(-1)">← 이전</BaseTextButton>
          <span class="text-xs text-ink-muted">{{ position }} / {{ counts.left }}</span>
          <BaseTextButton tone="muted" size="sm" @click="flow.move(1)">다음 →</BaseTextButton>
        </div>
      </template>
      <p v-else class="text-sm text-ink">모두 확인했어요. 글을 읽어 보고 최종본으로 저장해요.</p>
    </BaseCard>
  </div>

  <BaseCard v-if="lacking.length" padding="md" gap="tight">
    <h2 class="text-title-sm font-semibold text-ink">공고 요구 중 글에 없는 것</h2>
    <ul class="flex flex-col gap-1.5">
      <li v-for="m in lacking" :key="m.requirementId" class="flex gap-2 text-sm text-ink">
        <span
          :class="[
            'shrink-0 font-semibold',
            m.requirementType === 'REQUIRED' ? 'text-danger-600' : 'text-ink-muted',
          ]"
          >{{ typeLabel(m.requirementType) }}</span
        >
        <span class="min-w-0 break-words">{{ m.name }}</span>
      </li>
    </ul>
    <p class="text-xs text-ink-muted">지금 문항의 글 기준</p>
  </BaseCard>
</template>
