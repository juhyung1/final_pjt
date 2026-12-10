<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import type { FactRow } from '@/features/experiment/types/view'
import type { Experiment } from '@/types/experiment'
import ExperimentFacts from './ExperimentFacts.vue'
import BaseCard from '@/components/common/BaseCard.vue'

// S-14 상태별 영역(Figma "상태별 버튼": 연한 바탕 카드, 안쪽 여백 24·간격 10). 왼쪽에 "지금은 ○○이에요", 오른쪽에 그 상태에서 누를 수 있는 버튼.
//   계획: 시작하기 / 진행 중: 중단하기·회고 쓰고 완료하기(S-15) / 완료: 회고 보기(S-15)·전후 비교 보기(S-16) / 중단: 사유만.
// 완료한 실험의 회고 내용은 Figma 에 없어서(추가 제작 필요) 카드 아래에 그대로 둔다.
interface Props {
  experiment: Experiment
  starting?: boolean
}

const { experiment, starting = false } = defineProps<Props>()
defineEmits<{ (e: 'start'): void; (e: 'stop'): void }>()

const STATE_TEXT: Record<string, string> = {
  PLANNED: '계획 중이에요',
  IN_PROGRESS: '진행 중이에요',
  COMPLETED: '완료했어요',
  STOPPED: '중단했어요',
}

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
  <section
    class="flex flex-wrap items-center gap-2.5 rounded-lg border border-line-card bg-surface-soft p-6"
  >
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <p class="m-0 text-body-md font-semibold text-ink">{{ STATE_TEXT[experiment.status] }}</p>
      <p
        v-if="experiment.status === 'STOPPED'"
        class="m-0 text-label text-ink-soft wrap-anywhere whitespace-pre-wrap"
      >
        {{
          experiment.stopReason
            ? `중단 이유: ${experiment.stopReason}`
            : '중단한 이유를 적지 않았어요.'
        }}
      </p>
    </div>
    <template v-if="experiment.status === 'PLANNED'">
      <BaseButton :loading="starting" loading-text="시작 중…" @click="$emit('start')"
        >시작하기</BaseButton
      >
    </template>
    <template v-else-if="experiment.status === 'IN_PROGRESS'">
      <BaseButton variant="danger" @click="$emit('stop')">중단하기</BaseButton>
      <BaseButton :to="{ name: 'ExperimentRetro', params: { id: experiment.id } }">
        회고 쓰고 완료하기
      </BaseButton>
    </template>
    <template v-else-if="experiment.status === 'COMPLETED'">
      <BaseButton
        variant="secondary"
        :to="{ name: 'ExperimentRetro', params: { id: experiment.id } }"
      >
        회고 보기
      </BaseButton>
      <BaseButton
        variant="secondary"
        :to="{ name: 'ExperimentCompare', params: { id: experiment.id } }"
      >
        전후 비교 보기
      </BaseButton>
    </template>
  </section>
  <BaseCard gap="loose" v-if="experiment.status === 'COMPLETED'">
    <h2 class="font-heading text-lg text-ink">회고</h2>
    <ExperimentFacts v-if="retro" :rows="retroRows" />
    <p v-else class="text-sm text-ink-muted">회고 내용을 찾지 못했어요.</p>
  </BaseCard>
</template>
