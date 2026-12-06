<script setup>
import { computed, ref, useId, watch } from 'vue'
import {
  DEFAULT_PERIOD_DAYS,
  MAX_PERIOD_DAYS,
  PERIOD_PRESETS,
  defaultPeriod,
  periodDays,
  todayText,
} from '@/api/analyses'

// 분석 기간 고르기. 최근 7·14·30일 바로 고르기와 직접 지정(시작일~종료일)이 있다. 기본은 최근 14일이다.
// 라디오를 버튼처럼 꾸몄다. 직접 지정을 고르면 날짜 칸 두 개가 열린다.
const model = defineModel({ type: Object, required: true }) // { periodStart, periodEnd }

defineProps({
  error: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const name = useId()
const startId = useId()
const endId = useId()

// 지금 기간이 바로 고르기 중 하나와 맞으면 그 값, 아니면 'custom'.
function modeOf(period) {
  const today = todayText()
  if (period.periodEnd !== today) return 'custom'
  const days = periodDays(period.periodStart, period.periodEnd)
  return PERIOD_PRESETS.includes(days) ? days : 'custom'
}

const mode = ref(modeOf(model.value))

watch(mode, (value) => {
  if (value === 'custom') return
  model.value = defaultPeriod(value)
})

const today = computed(() => todayText())
// 시작일은 오늘에서 최대 기간만큼 앞까지 고를 수 있다.
const earliest = computed(() => defaultPeriod(MAX_PERIOD_DAYS).periodStart)

// 시작일·종료일을 잇달아 바꿀 때 앞의 값이 부모에 반영되기 전이라도 잃지 않도록 여기 값을 기준으로 합친다.
const draft = ref({ ...model.value })
watch(model, (value) => {
  draft.value = { ...value }
})

function setStart(value) {
  draft.value = { ...draft.value, periodStart: value }
  model.value = { ...draft.value }
}
function setEnd(value) {
  draft.value = { ...draft.value, periodEnd: value }
  model.value = { ...draft.value }
}

const summary = computed(() => {
  const days = periodDays(model.value.periodStart, model.value.periodEnd)
  return days && days > 0 ? `${model.value.periodStart} ~ ${model.value.periodEnd} (${days}일)` : ''
})
</script>

<template>
  <fieldset class="period" :disabled="disabled">
    <legend class="period__legend">새로 분석할 기간</legend>
    <div class="period__row">
      <label v-for="days in PERIOD_PRESETS" :key="days" class="period__option">
        <input v-model="mode" class="period__input" type="radio" :name="name" :value="days" />
        <span class="period__button">
          최근 {{ days }}일<template v-if="days === DEFAULT_PERIOD_DAYS"> (기본)</template>
        </span>
      </label>
      <label class="period__option">
        <input v-model="mode" class="period__input" type="radio" :name="name" value="custom" />
        <span class="period__button">직접 지정</span>
      </label>
    </div>

    <div v-if="mode === 'custom'" class="period__dates">
      <div class="period__field">
        <label :for="startId">시작일</label>
        <input
          :id="startId"
          type="date"
          :value="model.periodStart"
          :min="earliest"
          :max="today"
          @input="setStart($event.target.value)"
        />
      </div>
      <span class="period__tilde" aria-hidden="true">~</span>
      <div class="period__field">
        <label :for="endId">종료일</label>
        <input
          :id="endId"
          type="date"
          :value="model.periodEnd"
          :min="earliest"
          :max="today"
          @input="setEnd($event.target.value)"
        />
      </div>
    </div>

    <p v-if="error" class="period__error" role="alert">{{ error }}</p>
    <p v-else-if="summary" class="period__summary">{{ summary }}</p>
  </fieldset>
</template>

<style scoped>
.period {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.period__legend {
  padding: 0;
  margin-bottom: var(--space-2);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.period__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.period__option {
  position: relative;
}

.period__input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}

.period__button {
  display: inline-block;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
  cursor: pointer;
  background: var(--color-surface);
}

.period__input:checked + .period__button {
  border-color: var(--color-primary-600);
  background: var(--color-primary-600);
  color: var(--color-text-inverse);
}

.period__input:focus-visible + .period__button {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.period__input:disabled + .period__button {
  opacity: 0.6;
  cursor: not-allowed;
}

.period__dates {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.period__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  font-size: var(--font-size-sm);
}

.period__field input {
  padding: var(--space-1) var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font: inherit;
}

.period__tilde {
  padding-bottom: var(--space-1);
}

.period__summary {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.period__error {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}
</style>
