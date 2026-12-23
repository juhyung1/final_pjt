<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import CoverReviewCard from '@/components/posting/CoverReviewCard.vue'
import type { useCoverReviewFlow } from '@/features/posting/composables/useCoverReviewFlow'

// 짚은 문장: 남은 건수 막대와, 고칠 제안·근거 부족을 하나씩 보는 카드(이전·다음).
interface Props {
  flow: ReturnType<typeof useCoverReviewFlow>
  terms: string[]
}

const { flow, terms } = defineProps<Props>()
const { counts, current, position } = flow
const bars = computed(() => [
  { name: '확인함', count: counts.value.done, color: 'bg-success-600' },
  { name: '고칠 제안', count: counts.value.suggestion, color: 'bg-primary-600' },
  { name: '근거 부족', count: counts.value.claim, color: 'bg-amber-400' },
])

// 처리하면 누른 버튼이 사라질 수 있어 초점을 카드 자리에 둔다.
const box = useTemplateRef<HTMLElement>('box')
async function settle(run: () => void) {
  run()
  await nextTick()
  if (!flow.message.value) box.value?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <h2 class="text-sm font-semibold text-ink" role="status">
      첨삭 {{ counts.total }}건 중 {{ counts.left }}건 남음
    </h2>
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
  </div>
  <div
    ref="box"
    tabindex="-1"
    class="flex flex-col gap-3 border-t border-line-soft pt-4 outline-none"
    aria-live="polite"
  >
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
  </div>
</template>
