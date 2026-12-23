<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import type { ApiError } from '@/types/api'
import type { CompletedExperiment } from '@/features/analysis/types/view'

// 직무 희망 카드(S-28)의 "해 본 실험" 고르기 칸. 고른 직무에서 완료한 실험 중 하나(또는 "넣지 않음")를 고른다.
// 실험만 못 불러와도 카드는 만들 수 있어서 오류는 이 칸에만 보여 준다.
interface Props {
  options: CompletedExperiment[]
  chosenId: number | null
  error: ApiError | null
}

const { options, chosenId, error } = defineProps<Props>()
defineEmits<{ (e: 'pick', id: number | null): void; (e: 'retry'): void }>()

const optionText = (exp: CompletedExperiment) =>
  [exp.task, exp.jobRoleName, exp.completedDate].filter(Boolean).join(' · ')
</script>

<template>
  <p
    v-if="error"
    class="flex flex-wrap items-center gap-3 rounded-row border border-danger-line bg-white px-4 py-3 text-sm text-danger-ink"
    role="alert"
  >
    {{ error.message }}
    <BaseButton size="sm" variant="secondary" @click="$emit('retry')">다시 시도</BaseButton>
  </p>
  <div v-else-if="options.length === 0" class="flex flex-col gap-1.5">
    <p class="text-label font-semibold text-ink">해 본 실험 (선택)</p>
    <p class="text-xs text-ink-muted">
      고른 직무에서 완료한 실험이 없어요.
      <RouterLink class="font-semibold text-primary-600" :to="{ name: 'ExperimentProposal' }">
        실험하러 가기
      </RouterLink>
    </p>
  </div>
  <BaseSelect
    v-else
    label="해 본 실험 (선택)"
    hint="실험 이름·시간·완료 날짜만 카드에 들어가요."
    :model-value="chosenId ?? ''"
    @update:model-value="$emit('pick', $event === '' ? null : Number($event))"
  >
    <option value="">넣지 않음</option>
    <option v-for="exp in options" :key="exp.id" :value="exp.id">{{ optionText(exp) }}</option>
  </BaseSelect>
</template>
