<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import {
  DEFAULT_PERIOD_DAYS,
  MAX_PERIOD_DAYS,
  PERIOD_PRESETS,
  defaultPeriod,
  periodDays,
  todayText,
} from '@/api/analyses'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import type { AnalysisPeriod } from '@/types/analysis'
import type { Option } from '@/types/common'

// 분석 기간 고르기. 최근 7·14·30일 바로 고르기와 직접 지정(시작일~종료일)이 있다. 기본은 최근 14일이다.
// 바로 고르기는 공통 BaseOptionGroup(숨긴 라디오 + 칸)이다. 직접 지정을 고르면 날짜 칸 두 개가 열린다.
type Mode = number | 'custom'

interface Props {
  error?: string
  disabled?: boolean
}

const { error = '', disabled = false } = defineProps<Props>()
const model = defineModel<AnalysisPeriod>({ required: true })

const name = useId()

const options: Option<Mode>[] = [
  ...PERIOD_PRESETS.map((days) => ({
    value: days,
    label: days === DEFAULT_PERIOD_DAYS ? `최근 ${days}일 (기본)` : `최근 ${days}일`,
  })),
  { value: 'custom', label: '직접 지정' },
]

// 지금 기간이 바로 고르기 중 하나와 맞으면 그 값, 아니면 'custom'.
function modeOf(period: AnalysisPeriod): Mode {
  if (period.periodEnd !== todayText()) return 'custom'
  const days = periodDays(period.periodStart, period.periodEnd)
  return days !== null && PERIOD_PRESETS.includes(days) ? days : 'custom'
}

const mode = ref<Mode | null>(modeOf(model.value))

watch(mode, (value) => {
  if (value === null || value === 'custom') return
  model.value = defaultPeriod(value)
})

const today = computed(() => todayText())
// 시작일은 오늘에서 최대 기간만큼 앞까지 고를 수 있다.
const earliest = computed(() => defaultPeriod(MAX_PERIOD_DAYS).periodStart)

// 시작일·종료일을 잇달아 바꿀 때 앞의 값이 부모에 반영되기 전이라도 잃지 않도록 여기 값을 기준으로 합친다.
const draft = ref<AnalysisPeriod>({ ...model.value })
watch(model, (value) => {
  draft.value = { ...value }
})

function setStart(value: string | number) {
  draft.value = { ...draft.value, periodStart: String(value) }
  model.value = { ...draft.value }
}
function setEnd(value: string | number) {
  draft.value = { ...draft.value, periodEnd: String(value) }
  model.value = { ...draft.value }
}

const summary = computed(() => {
  const days = periodDays(model.value.periodStart, model.value.periodEnd)
  return days && days > 0 ? `${model.value.periodStart} ~ ${model.value.periodEnd} (${days}일)` : ''
})
</script>

<template>
  <fieldset
    class="m-0 flex min-w-0 flex-col gap-3 border-0 p-0 disabled:opacity-60"
    :disabled="disabled"
  >
    <legend class="mb-2 p-0 text-label font-semibold text-ink">분석 기간</legend>
    <BaseOptionGroup v-model="mode" :options="options" :name="name" label="분석 기간 바로 고르기" />

    <div v-if="mode === 'custom'" class="flex flex-wrap items-end gap-2">
      <BaseInput
        label="시작일"
        type="date"
        :model-value="model.periodStart"
        :min="earliest"
        :max="today"
        @update:model-value="setStart"
      />
      <span class="pb-2.5 text-ink-soft" aria-hidden="true">~</span>
      <BaseInput
        label="종료일"
        type="date"
        :model-value="model.periodEnd"
        :min="earliest"
        :max="today"
        @update:model-value="setEnd"
      />
    </div>

    <p v-if="error" class="text-body-sm text-danger-ink" role="alert">{{ error }}</p>
    <p v-else-if="summary" class="text-body-sm text-ink-soft">{{ summary }}</p>
  </fieldset>
</template>
