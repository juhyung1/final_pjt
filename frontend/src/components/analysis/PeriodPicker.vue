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

// 분석 기간 고르기(제목은 "새로 분석할 기간", 2026-12-06 팀 결정으로 #272 문구 유지): 최근 7·14·30일 바로 고르기 + 직접 지정, 오른쪽에 날짜 칸 두 개.
// 날짜 칸은 늘 보이고 지금 기간을 보여 준다. 칸을 고치면 "직접 지정"으로 바뀐다. 기본은 최근 14일이다.
type Mode = number | 'custom'

interface Props {
  error?: string
  disabled?: boolean
}

const { error = '', disabled = false } = defineProps<Props>()
const model = defineModel<AnalysisPeriod>({ required: true })

const name = useId()

const options: Option<Mode>[] = [
  ...PERIOD_PRESETS.map((days) => ({ value: days, label: `최근 ${days}일` })),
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
  // 부모가 기간을 바꾼 경우(예: "최근 30일로 다시 분석")에도 칩이 지금 기간을 가리키게 맞춘다.
  // 칩이 예전 값 그대로면 같은 칩을 다시 눌러도 mode 가 안 바뀌어 기간이 되돌아가지 않는다.
  mode.value = modeOf(value)
})

function setDate(key: keyof AnalysisPeriod, value: string | number) {
  mode.value = 'custom'
  draft.value = { ...draft.value, [key]: String(value) }
  model.value = { ...draft.value }
}

const hint = `기본은 오늘까지 최근 ${DEFAULT_PERIOD_DAYS}일 · 직접 지정을 고르면 날짜 칸이 열려요`
</script>

<template>
  <fieldset
    class="m-0 flex min-w-0 flex-wrap items-center gap-3 border-0 p-0 disabled:opacity-60"
    :disabled="disabled"
  >
    <legend class="sr-only">새로 분석할 기간</legend>
    <span class="text-label font-semibold text-ink" aria-hidden="true">새로 분석할 기간</span>
    <BaseOptionGroup
      v-model="mode"
      :options="options"
      :name="name"
      label="분석 기간 바로 고르기"
      variant="chip"
    />
    <!-- 좁은 화면에서는 두 날짜 칸이 한 줄 폭을 반씩 나눠 10글자가 잘리지 않게 하고, md 부터 140px 고정이다. -->
    <div class="flex w-full items-center gap-1.5 md:w-auto">
      <div class="min-w-0 flex-1 md:w-35 md:flex-none [&_input]:text-sm md:[&_input]:text-md">
        <BaseInput
          type="date"
          aria-label="시작일"
          :model-value="model.periodStart"
          :min="earliest"
          :max="today"
          @update:model-value="setDate('periodStart', $event)"
        />
      </div>
      <span class="text-sm text-ink-soft" aria-hidden="true">~</span>
      <div class="min-w-0 flex-1 md:w-35 md:flex-none [&_input]:text-sm md:[&_input]:text-md">
        <BaseInput
          type="date"
          aria-label="종료일"
          :model-value="model.periodEnd"
          :min="earliest"
          :max="today"
          @update:model-value="setDate('periodEnd', $event)"
        />
      </div>
    </div>
    <p v-if="error" class="ml-auto text-xs text-danger-ink" role="alert">{{ error }}</p>
    <p v-else class="ml-auto text-xs text-ink-muted">{{ hint }}</p>
  </fieldset>
</template>
