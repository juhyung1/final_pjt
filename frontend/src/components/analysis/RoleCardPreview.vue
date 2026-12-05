<script setup lang="ts">
import { computed } from 'vue'
import { holdReasonText, scoreText } from '@/api/analyses'
import type { AnalysisScore } from '@/types/analysis'
import { cn } from '@/utils/cn'

// S-28 카드 본문. 직무 1~2개의 두 축 값(숫자 + 막대)과 실험 1건을 한 장으로 보여 준다.
// 새 점수를 만들지 않고 받은 값을 그대로 쓴다. 직무끼리 순위·차이·우열·4분면 이름은 넣지 않는다.
// 막대는 숫자의 보조라서 스크린 리더에는 숫자 글자만 읽힌다(색만으로 전달하지 않는다).
interface CardExperiment {
  task: string
  budgetMinutes: number | null
  completedDate?: string | null
}

interface Props {
  /** 직무별 점수(jobRoleName, experienceScore, preferenceScore, holdReason) */
  roles: Pick<
    AnalysisScore,
    'jobRoleId' | 'jobRoleName' | 'experienceScore' | 'preferenceScore' | 'holdReason'
  >[]
  experiment?: CardExperiment | null
  periodStart?: string
  periodEnd?: string
  /** 비어 있으면 카드에 이름을 쓰지 않는다 */
  nickname?: string
}

const {
  roles,
  experiment = null,
  periodStart = '',
  periodEnd = '',
  nickname = '',
} = defineProps<Props>()

const AXES = [
  { key: 'experienceScore', label: '해본 정도', hint: '핵심 역량 기준' },
  { key: 'preferenceScore', label: '다시 하고 싶은 정도', hint: '체크인 기준' },
] as const

const title = computed(() => (nickname ? `${nickname}의 역할 희망 카드` : '역할 희망 카드'))

function widthOf(value: number): string {
  return `${Math.min(100, Math.max(0, value))}%`
}

// 값이 하나라도 비어 있으면 그 직무의 보류 이유를 풀어 쓴다.
function holdTextOf(role: Props['roles'][number]): string {
  if (role.experienceScore !== null && role.preferenceScore !== null) return ''
  return holdReasonText(role.holdReason)
}

// 직무마다 두 축의 값을 미리 꺼내 둔다(템플릿에서 null 을 좁히기 쉽게).
const cards = computed(() =>
  roles.map((role) => ({
    role,
    hold: holdTextOf(role),
    axes: AXES.map((axis) => ({ ...axis, value: role[axis.key] })),
  })),
)
</script>

<template>
  <article
    class="flex flex-col gap-5 rounded-card border border-line-card bg-white p-5"
    aria-labelledby="role-card-title"
  >
    <header class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="role-card-title" class="font-heading text-title-md font-bold wrap-anywhere text-ink">
        {{ title }}
      </h2>
      <p v-if="periodStart" class="text-body-sm text-ink-muted">
        기준
        <time :datetime="periodStart">{{ periodStart }}</time>
        ~
        <time :datetime="periodEnd">{{ periodEnd }}</time>
      </p>
    </header>

    <!-- 직무가 둘이면 넓은 화면에서 나란히, 좁은 화면(360px)에서는 위아래로 쌓인다. -->
    <div class="flex flex-wrap gap-4">
      <section
        v-for="{ role, hold, axes } in cards"
        :key="role.jobRoleId"
        class="flex min-w-0 flex-1 basis-60 flex-col gap-3 rounded-row border border-line-card bg-surface-soft p-4"
      >
        <h3 class="text-body-lg font-bold text-ink">{{ role.jobRoleName }}</h3>
        <dl class="m-0 flex flex-col gap-3">
          <div v-for="axis in axes" :key="axis.key" class="flex flex-col gap-1">
            <dt class="text-body-sm font-semibold text-ink">
              {{ axis.label }}
              <span class="ml-1 text-caption font-normal text-ink-muted">{{ axis.hint }}</span>
            </dt>
            <dd class="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span
                :class="
                  cn(
                    'font-number text-title-md leading-tight font-bold text-ink',
                    axis.value === null && 'font-body text-body-lg font-semibold text-ink-muted',
                  )
                "
              >
                {{ scoreText(axis.value) }}
              </span>
              <span v-if="axis.value !== null" class="text-caption text-ink-muted">/ 100</span>
              <span
                class="print-exact block h-2 basis-full overflow-hidden rounded-full bg-line"
                aria-hidden="true"
              >
                <span
                  v-if="axis.value !== null"
                  class="print-exact block h-full rounded-full bg-primary"
                  :style="{ width: widthOf(axis.value) }"
                />
              </span>
            </dd>
          </div>
        </dl>
        <p v-if="hold" class="text-caption text-ink-muted">{{ hold }}</p>
      </section>
    </div>

    <p
      v-if="experiment"
      class="print-exact flex flex-col gap-1 rounded-row border-l-4 border-primary bg-primary-soft px-4 py-3"
    >
      <span class="text-caption text-ink-muted">해 본 실험</span>
      <span class="font-semibold wrap-anywhere text-ink">{{ experiment.task }}</span>
      <span class="text-body-sm text-ink-muted">
        {{ experiment.budgetMinutes }}분
        <template v-if="experiment.completedDate">
          · <time :datetime="experiment.completedDate">{{ experiment.completedDate }}</time> 완료
        </template>
        <template v-else> · 완료</template>
      </span>
    </p>

    <footer class="text-caption text-ink-muted">
      탐색용 참고 값이에요. 직무끼리 순위가 아니에요.
    </footer>
  </article>
</template>
