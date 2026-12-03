<script setup>
import { computed } from 'vue'
import { holdReasonText, scoreText } from '@/api/analyses'

// S-28 카드 본문. 직무 1~2개의 두 축 값(숫자 + 막대)과 실험 1건을 한 장으로 보여 준다.
// 새 점수를 만들지 않고 받은 값을 그대로 쓴다. 직무끼리 순위·차이·우열·4분면 이름은 넣지 않는다.
// 막대는 숫자의 보조라서 스크린 리더에는 숫자 글자만 읽힌다(색만으로 전달하지 않는다).
const props = defineProps({
  roles: { type: Array, required: true }, // 직무별 점수(jobRoleName, experienceScore, preferenceScore, holdReason)
  experiment: { type: Object, default: null }, // { task, budgetMinutes, completedDate } | null
  periodStart: { type: String, default: '' },
  periodEnd: { type: String, default: '' },
  nickname: { type: String, default: '' }, // 비어 있으면 카드에 이름을 쓰지 않는다
})

const AXES = [
  { key: 'experienceScore', label: '해본 정도', hint: '핵심 역량 기준' },
  { key: 'preferenceScore', label: '다시 하고 싶은 정도', hint: '체크인 기준' },
]

const title = computed(() =>
  props.nickname ? `${props.nickname}의 역할 희망 카드` : '역할 희망 카드',
)

function widthOf(value) {
  const clamped = Math.min(100, Math.max(0, value))
  return `${clamped}%`
}

// 값이 하나라도 비어 있으면 그 직무의 보류 이유를 풀어 쓴다.
function holdTextOf(role) {
  if (role.experienceScore !== null && role.preferenceScore !== null) return ''
  return holdReasonText(role.holdReason)
}
</script>

<template>
  <article class="card" aria-labelledby="role-card-title">
    <header class="card__head">
      <h2 id="role-card-title" class="card__title">{{ title }}</h2>
      <p v-if="periodStart" class="card__period">
        기준
        <time :datetime="periodStart">{{ periodStart }}</time>
        ~
        <time :datetime="periodEnd">{{ periodEnd }}</time>
      </p>
    </header>

    <div class="card__roles">
      <section v-for="role in roles" :key="role.jobRoleId" class="role">
        <h3 class="role__name">{{ role.jobRoleName }}</h3>
        <dl class="role__axes">
          <div v-for="axis in AXES" :key="axis.key" class="axis">
            <dt class="axis__label">
              {{ axis.label }}
              <span class="axis__hint">{{ axis.hint }}</span>
            </dt>
            <dd class="axis__body">
              <span class="axis__value" :class="{ 'axis__value--empty': role[axis.key] === null }">
                {{ scoreText(role[axis.key]) }}
              </span>
              <span v-if="role[axis.key] !== null" class="axis__max">/ 100</span>
              <span class="axis__track" aria-hidden="true">
                <span
                  v-if="role[axis.key] !== null"
                  class="axis__fill"
                  :style="{ width: widthOf(role[axis.key]) }"
                />
              </span>
            </dd>
          </div>
        </dl>
        <p v-if="holdTextOf(role)" class="role__hold">{{ holdTextOf(role) }}</p>
      </section>
    </div>

    <p v-if="experiment" class="card__experiment">
      <span class="card__experiment-label">해 본 실험</span>
      <span class="card__experiment-task">{{ experiment.task }}</span>
      <span class="card__experiment-meta">
        {{ experiment.budgetMinutes }}분
        <template v-if="experiment.completedDate">
          · <time :datetime="experiment.completedDate">{{ experiment.completedDate }}</time> 완료
        </template>
        <template v-else> · 완료</template>
      </span>
    </p>

    <footer class="card__note">탐색용 참고 값이에요. 직무끼리 순위가 아니에요.</footer>
  </article>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-1) var(--space-4);
}

.card__title {
  font-size: var(--font-size-xl);
  overflow-wrap: anywhere;
}

.card__period {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

/* 직무가 둘이면 넓은 화면에서 나란히, 좁은 화면(360px)에서는 위아래로 쌓인다. */
.card__roles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: var(--space-4);
}

.role {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
  padding: var(--space-4);
  background: var(--color-neutral-50);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.role__name {
  font-size: var(--font-size-lg);
}

.role__axes {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.axis {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.axis__label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.axis__hint {
  margin-left: var(--space-1);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-regular);
  color: var(--color-text-muted);
}

.axis__body {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-2);
}

.axis__value {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-tight);
}

.axis__value--empty {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.axis__max {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.axis__track {
  display: block;
  flex-basis: 100%;
  height: 8px;
  overflow: hidden;
  background: var(--color-neutral-200);
  border-radius: var(--radius-full);
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

.axis__fill {
  display: block;
  height: 100%;
  background: var(--color-primary-600);
  border-radius: var(--radius-full);
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

.role__hold {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.card__experiment {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3) var(--space-4);
  border-left: 4px solid var(--color-primary-500);
  background: var(--color-primary-50);
  border-radius: var(--radius-sm);
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

.card__experiment-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.card__experiment-task {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.card__experiment-meta {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.card__note {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}
</style>
