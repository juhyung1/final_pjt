<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { Experiment } from '@/types/experiment'

// S-14 "계획" 카드(Figma, 안쪽 여백 24·간격 18): 제목 줄 오른쪽에 수정(계획 상태에서만 켜짐, 아니면 흐린 글자)·삭제(빨강),
// 아래에 할 일·시간 / 기대 결과물·판단 기준을 두 칸씩, 맨 아래 12px 안내.
interface Props {
  experiment: Experiment
  editable: boolean
}

const props = defineProps<Props>()
defineEmits<{ (e: 'edit'): void; (e: 'delete'): void }>()

const rows = computed(() => [
  [
    { label: '할 일', value: props.experiment.task },
    {
      label: '시간',
      value: props.experiment.budgetMinutes ? `${props.experiment.budgetMinutes}분` : '',
    },
  ],
  [
    { label: '기대 결과물', value: props.experiment.expectedOutput },
    { label: '판단 기준', value: props.experiment.criterion },
  ],
])
</script>

<template>
  <BaseCard gap="loose">
    <template #header>
      <div class="flex items-center gap-3">
        <h2 class="font-heading text-lg text-ink">계획</h2>
        <BaseTextButton v-if="editable" class="ml-auto" @click="$emit('edit')">수정</BaseTextButton>
        <span v-else class="ml-auto text-label font-semibold text-ink-faint">수정</span>
        <BaseTextButton tone="danger" @click="$emit('delete')">삭제</BaseTextButton>
      </div>
    </template>
    <dl v-for="(row, i) in rows" :key="i" class="m-0 flex gap-4">
      <div v-for="fact in row" :key="fact.label" class="flex min-w-0 flex-1 flex-col gap-1">
        <dt class="text-xs font-semibold text-ink-muted">{{ fact.label }}</dt>
        <dd class="m-0 text-body-md font-semibold wrap-anywhere text-ink">
          <template v-if="fact.value">{{ fact.value }}</template>
          <span v-else class="font-normal text-ink-muted">적지 않았어요</span>
        </dd>
      </div>
    </dl>
    <p class="text-xs text-ink-muted">
      수정은 계획 상태에서만 할 수 있어요. 삭제는 모든 상태에서 되고, 완료한 실험을 지우면 회고도
      함께 지워져요.
    </p>
  </BaseCard>
</template>
