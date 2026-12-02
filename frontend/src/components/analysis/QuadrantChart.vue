<script setup>
import { computed } from 'vue'
import { holdReasonText, QUADRANTS, scoreText } from '@/api/analyses'

// S-10 4분면. x = 해본 정도, y = 다시 하고 싶은 정도(0~100), 점 = 직무.
// 두 축 값이 모두 있는 직무만 찍고, 보류(근거 부족)는 아래 목록에 따로 보여 준다.
// 점은 <button> 이라 키보드로 닿고, 누르면 select 로 직무 id 를 알린다.
const props = defineProps({
  scores: { type: Array, required: true },
  selectedId: { type: Number, default: null },
})

defineEmits(['select'])

const plotted = computed(() => props.scores.filter((s) => s.plottable))
const held = computed(() => props.scores.filter((s) => !s.plottable))

// 오른쪽 절반의 점은 이름을 왼쪽에 둬서 차트 밖으로 나가지 않게 한다.
const labelOnLeft = (score) => score.experienceScore > 55

function label(score) {
  return `${score.jobRoleName}, 해본 정도 ${scoreText(score.experienceScore)}, 다시 하고 싶은 정도 ${scoreText(score.preferenceScore)}`
}
</script>

<template>
  <div class="chart">
    <p class="chart__axis">↑ 다시 하고 싶은 정도</p>

    <div class="chart__plot" role="group" aria-label="직무 4분면 차트">
      <div class="chart__cell chart__cell--top-left">
        <span>{{ QUADRANTS.EXPAND_EXPERIENCE.label }}</span>
      </div>
      <div class="chart__cell chart__cell--top-right">
        <span>{{ QUADRANTS.NEXT_CANDIDATE.label }}</span>
      </div>
      <div class="chart__cell chart__cell--bottom-left">
        <span>{{ QUADRANTS.LOW_PRIORITY.label }}</span>
      </div>
      <div class="chart__cell chart__cell--bottom-right">
        <span>{{ QUADRANTS.CHECK_PREFERENCE.label }}</span>
      </div>

      <button
        v-for="score in plotted"
        :key="score.jobRoleId"
        type="button"
        class="point"
        :class="[
          `point--${QUADRANTS[score.quadrant].tone}`,
          { 'point--selected': score.jobRoleId === selectedId },
        ]"
        :style="{ left: `${score.experienceScore}%`, bottom: `${score.preferenceScore}%` }"
        :aria-label="label(score)"
        :aria-pressed="score.jobRoleId === selectedId"
        @click="$emit('select', score.jobRoleId)"
      >
        <span class="point__dot" aria-hidden="true"></span>
        <span
          class="point__name"
          :class="{ 'point__name--left': labelOnLeft(score) }"
          aria-hidden="true"
        >
          {{ score.jobRoleName }}
        </span>
      </button>
    </div>

    <p class="chart__axis chart__axis--x">해본 정도 →</p>

    <p v-if="plotted.length === 0" class="chart__none">
      아직 4분면에 찍을 수 있는 직무가 없어요. 아래 보류 이유를 확인해 주세요.
    </p>

    <section v-if="held.length" class="hold" aria-labelledby="hold-title">
      <h3 id="hold-title" class="hold__title">보류</h3>
      <p class="hold__desc">근거가 부족해서 4분면에 찍지 않았어요.</p>
      <ul class="hold__list">
        <li v-for="score in held" :key="score.jobRoleId">
          <button
            type="button"
            class="hold__item"
            :class="{ 'hold__item--selected': score.jobRoleId === selectedId }"
            :aria-pressed="score.jobRoleId === selectedId"
            @click="$emit('select', score.jobRoleId)"
          >
            <span class="hold__name">{{ score.jobRoleName }}</span>
            <span class="hold__reason">{{ holdReasonText(score.holdReason) }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.chart {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.chart__axis {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.chart__axis--x {
  text-align: right;
}

.chart__none {
  padding: var(--space-3);
  background: var(--color-neutral-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

/* 가장자리에 찍힌 점이 잘리지 않게 바깥 여백을 둔다. */
.chart__plot {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  aspect-ratio: 1;
  margin: var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
}

.chart__cell {
  display: flex;
  padding: var(--space-2);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
  pointer-events: none;
}

.chart__cell--top-left {
  background: var(--color-success-50);
}

.chart__cell--top-right {
  justify-content: flex-end;
  background: var(--color-primary-50);
}

.chart__cell--bottom-left {
  align-items: flex-end;
  background: var(--color-neutral-50);
}

.chart__cell--bottom-right {
  align-items: flex-end;
  justify-content: flex-end;
  background: var(--color-warning-50);
}

.chart__cell--top-left,
.chart__cell--top-right {
  border-bottom: 1px dashed var(--color-border-strong);
}

.chart__cell--top-left,
.chart__cell--bottom-left {
  border-right: 1px dashed var(--color-border-strong);
}

/* 점 버튼: 누르기 쉽게 28px 영역을 잡고, 눈에 보이는 점은 그 안의 16px 이다. */
.point {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  background: transparent;
  transform: translate(-50%, 50%);
}

.point__dot {
  width: 16px;
  height: 16px;
  border: 2px solid var(--color-surface);
  border-radius: var(--radius-full);
  box-shadow: var(--shadow-sm);
  background: var(--color-neutral-500);
}

.point--primary .point__dot {
  background: var(--color-primary-600);
}

.point--success .point__dot {
  background: var(--color-success-600);
}

.point--warning .point__dot {
  background: var(--color-warning-600);
}

.point--selected .point__dot {
  outline: 2px solid var(--color-text);
  outline-offset: 2px;
}

.point__name {
  position: absolute;
  left: 100%;
  top: 50%;
  transform: translateY(-50%);
  padding: 0 var(--space-1);
  background: var(--color-surface);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  white-space: nowrap;
}

.point__name--left {
  left: auto;
  right: 100%;
}

.hold {
  margin-top: var(--space-2);
}

.hold__title {
  font-size: var(--font-size-md);
}

.hold__desc {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.hold__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.hold__item {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  width: 100%;
  padding: var(--space-3);
  background: var(--color-neutral-50);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  text-align: left;
}

.hold__item:hover {
  background: var(--color-neutral-100);
}

.hold__item--selected {
  border-color: var(--color-text);
}

.hold__name {
  font-weight: var(--font-weight-medium);
}

.hold__reason {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

@media (min-width: 768px) {
  .chart__plot {
    aspect-ratio: 16 / 10;
  }
}
</style>
