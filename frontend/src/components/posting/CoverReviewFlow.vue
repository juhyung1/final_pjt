<script setup lang="ts">
import { watch } from 'vue'
import CoverCompareStep from '@/components/posting/CoverCompareStep.vue'
import CoverFinishStep from '@/components/posting/CoverFinishStep.vue'
import CoverHighlightStep from '@/components/posting/CoverHighlightStep.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { useCoverReviewFlow } from '@/features/posting/composables/useCoverReviewFlow'
import { cn } from '@/utils/cn'
import type { CoverSuggestion } from '@/types/cover'

// 자소서 첨삭 3단계 흐름: 1 형광펜 제안 → 2 전·후 비교 → 3 마무리. 글은 입력 칸 값(text)을 그대로 고친다.
interface Props {
  text: string
  suggestions: CoverSuggestion[]
  limit: number
  /** 문항별 상태를 가진 흐름. 화면이 사라져도 기록이 남도록 부모(composable 호출한 곳)가 가진다 */
  flow: ReturnType<typeof useCoverReviewFlow>
  saving: boolean
  /** 최종본으로 저장한 뒤 바뀐 것이 없는가 */
  finalSaved: boolean
}

const props = defineProps<Props>()
defineEmits<{ (e: 'save'): void }>()
// 이 화면이 나타나거나 제안 배열(문항)이 바뀌면 그 문항의 상태를 준비한다.
props.flow.ensure()
watch(
  () => props.suggestions,
  () => props.flow.ensure(),
)
const flow = props.flow
const STEPS = ['형광펜 제안', '전·후 비교', '마무리']
</script>

<template>
  <BaseCard aria-label="첨삭 단계">
    <ol class="m-0 flex list-none flex-wrap items-center gap-2 p-0" aria-label="첨삭 단계">
      <li
        v-for="(name, i) in STEPS"
        :key="name"
        :aria-current="flow.step.value === i + 1 ? 'step' : undefined"
        :class="
          cn(
            'rounded-full px-3 py-1 text-chip',
            flow.step.value === i + 1
              ? 'bg-primary-600 font-semibold text-white'
              : 'bg-chip-neutral text-text-muted',
          )
        "
      >
        {{ i + 1 }} {{ name }}
      </li>
    </ol>

    <CoverHighlightStep
      v-if="flow.step.value === 1"
      :parts="flow.highlight.value.parts"
      :suggestions="suggestions"
      :active-index="flow.activeIndex.value"
      :message="flow.message.value"
      :unplaced="flow.unplaced.value"
      :pending-count="flow.pendingCount.value"
      @open="flow.open"
      @apply="flow.applyActive"
      @dismiss="flow.dismissActive"
      @next="flow.goCompare"
    />
    <CoverCompareStep
      v-else-if="flow.step.value === 2"
      :original="flow.original.value"
      :revised="text"
      @confirm="flow.confirm"
      @revert="flow.revertAll"
      @edit="flow.backToEdit"
    />
    <CoverFinishStep
      v-else
      :text="text"
      :limit="limit"
      :versions="flow.versions.value"
      :final-saved="finalSaved"
      :saving="saving"
      @save="$emit('save')"
      @restore="flow.restore"
      @edit="flow.backToEdit"
    />
  </BaseCard>
</template>
