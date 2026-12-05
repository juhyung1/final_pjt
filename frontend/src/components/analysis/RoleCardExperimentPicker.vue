<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import type { ApiError } from '@/types/api'
import type { CompletedExperiment } from '@/features/analysis/types/view'

// 역할 희망 카드(S-28)의 "해 본 실험 (선택)". 고른 직무에서 완료한 실험 중 하나(또는 "실험 없이")를 고른다.
// 실험만 못 불러와도 카드는 만들 수 있어서 오류는 이 칸에만 보여 준다.
interface Props {
  options: CompletedExperiment[]
  chosenId: number | null
  error: ApiError | null
}

const { options, chosenId, error } = defineProps<Props>()
defineEmits<{ (e: 'pick', id: number | null): void; (e: 'retry'): void }>()
</script>

<template>
  <fieldset class="m-0 min-w-0 border-0 p-0">
    <legend class="mb-2 p-0 text-body-md font-semibold text-ink">해 본 실험 (선택)</legend>
    <p
      v-if="error"
      class="flex flex-wrap items-center gap-3 rounded-row border border-danger-line bg-white px-4 py-3 text-body-sm text-danger-ink"
      role="alert"
    >
      {{ error.message }}
      <BaseButton size="sm" variant="secondary" @click="$emit('retry')">다시 시도</BaseButton>
    </p>
    <ul v-else class="flex flex-col gap-2">
      <li>
        <label class="flex min-h-10 items-start gap-2 py-1 text-body-md text-ink">
          <input
            class="mt-1 size-4.5 flex-none"
            type="radio"
            name="experiment"
            :checked="chosenId === null"
            @change="$emit('pick', null)"
          />
          <span>실험 없이</span>
        </label>
      </li>
      <li v-for="exp in options" :key="exp.id">
        <label class="flex min-h-10 items-start gap-2 py-1 text-body-md text-ink">
          <input
            class="mt-1 size-4.5 flex-none"
            type="radio"
            name="experiment"
            :checked="chosenId === exp.id"
            @change="$emit('pick', exp.id)"
          />
          <span>
            {{ exp.task }}
            <span class="block text-body-sm text-ink-muted">
              {{ exp.jobRoleName }} · {{ exp.budgetMinutes }}분
              <template v-if="exp.completedDate">· {{ exp.completedDate }}</template>
            </span>
          </span>
        </label>
      </li>
    </ul>
    <p v-if="!error && options.length === 0" class="mt-1 text-body-sm text-ink-muted">
      고른 직무에서 완료한 실험이 없어요.
      <RouterLink class="font-semibold text-primary" :to="{ name: 'ExperimentProposal' }">
        실험하러 가기
      </RouterLink>
    </p>
    <p v-else-if="!error" class="mt-1 text-body-sm text-ink-muted">
      실험 이름·시간·완료 날짜만 카드에 들어가요. 회고 내용과 링크는 넣지 않아요.
    </p>
  </fieldset>
</template>
