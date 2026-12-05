<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { FactRow } from '@/features/experiment/types/view'
import type { Experiment } from '@/types/experiment'
import ExperimentFacts from './ExperimentFacts.vue'

// S-14 상태별 영역: 계획이면 시작, 진행 중이면 중단·회고, 완료면 회고 내용과 전후 비교, 중단이면 사유.
interface Props {
  experiment: Experiment
  starting?: boolean
}

const { experiment, starting = false } = defineProps<Props>()
defineEmits<{ (e: 'start'): void; (e: 'stop'): void }>()

const router = useRouter()

const retro = computed(() => experiment.retrospective)
// http(s) 로 시작하는 링크만 누를 수 있게 한다.
const retroLink = computed(() => {
  const link = retro.value?.outputLink
  return typeof link === 'string' && /^https?:\/\//i.test(link) ? link : ''
})

const retroRows = computed<FactRow[]>(() => {
  const r = retro.value
  if (!r) return []
  return [
    { label: '실제로 한 일', value: r.actual, emptyText: '', long: true },
    {
      label: '결과물 링크',
      value: r.outputLink,
      emptyText: '없어요',
      href: retroLink.value || undefined,
    },
    { label: '어려웠던 점', value: r.difficulty, emptyText: '적지 않았어요' },
    {
      label: '다시 하고 싶은 정도',
      value: r.retryIntent != null ? `${r.retryIntent} / 5` : null,
      emptyText: '답하지 않았어요',
    },
  ]
})
</script>

<template>
  <BaseCard v-if="experiment.status === 'PLANNED'" title="다음 단계">
    <p class="text-ink-muted">준비가 되면 시작하고, 끝나면 회고를 남겨 완료해요.</p>
    <div class="flex flex-wrap justify-end gap-2">
      <BaseButton :loading="starting" @click="$emit('start')">시작하기</BaseButton>
    </div>
  </BaseCard>

  <BaseCard v-else-if="experiment.status === 'IN_PROGRESS'" title="진행 중이에요">
    <p class="text-ink-muted">회고를 저장하면 실험이 완료돼요.</p>
    <div class="flex flex-wrap justify-end gap-2">
      <BaseButton variant="secondary" @click="$emit('stop')">중단하기</BaseButton>
      <BaseButton @click="router.push({ name: 'ExperimentRetro', params: { id: experiment.id } })">
        회고 쓰고 완료하기
      </BaseButton>
    </div>
  </BaseCard>

  <template v-else-if="experiment.status === 'COMPLETED'">
    <BaseCard title="회고">
      <ExperimentFacts v-if="retro" :rows="retroRows" />
      <p v-else class="text-ink-muted">회고 내용을 찾지 못했어요.</p>
    </BaseCard>
    <div class="flex flex-wrap justify-end gap-2">
      <BaseButton
        variant="secondary"
        @click="router.push({ name: 'ExperimentCompare', params: { id: experiment.id } })"
      >
        전후 비교 보기
      </BaseButton>
    </div>
  </template>

  <BaseCard v-else-if="experiment.status === 'STOPPED'" title="중단했어요">
    <p v-if="experiment.stopReason" class="break-words whitespace-pre-wrap">
      {{ experiment.stopReason }}
    </p>
    <p v-else class="text-ink-muted">중단한 사유를 적지 않았어요.</p>
  </BaseCard>
</template>
