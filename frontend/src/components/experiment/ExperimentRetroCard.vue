<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { FactRow } from '@/features/experiment/types/view'
import type { Experiment } from '@/types/experiment'
import ExperimentFacts from './ExperimentFacts.vue'

// S-14 완료한 실험의 회고 내용.
interface Props {
  experiment: Experiment
}

const { experiment } = defineProps<Props>()

const retro = computed(() => experiment.retrospective)
// http(s) 로 시작하는 링크만 누를 수 있게 한다. 링크를 여러 개 적었으면 줄마다 보여 준다. 예전 회고는 outputLink 하나만 있어도 normalizeRetrospective 가 한 개짜리 목록으로 만든다.
const retroLinks = computed(() =>
  (retro.value?.outputLinks ?? [])
    .filter((link) => /^https?:\/\//i.test(link))
    .map((link) => ({ text: link, href: link })),
)

const retroRows = computed<FactRow[]>(() => {
  const r = retro.value
  if (!r) return []
  return [
    { label: '실제로 한 일', value: r.actual, emptyText: '', long: true },
    {
      label: '결과물 링크',
      value: r.outputLinks[0] ?? r.outputLink,
      emptyText: '아직 없어요',
      links: retroLinks.value,
    },
    { label: '어려웠던 점', value: r.difficulty, emptyText: '적지 않았어요' },
    {
      label: '다시 하고 싶은 정도',
      value: r.retryIntent != null ? `${r.retryIntent} / 5` : null,
      emptyText: '적지 않았어요',
    },
  ]
})
</script>

<template>
  <BaseCard title="회고" gap="md">
    <ExperimentFacts v-if="retro" class="text-body-md text-ink" :rows="retroRows" />
    <p v-else class="text-sm text-ink-muted">회고 내용을 찾지 못했어요.</p>
  </BaseCard>
</template>
