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
  periodEnd?: string
  /** 비어 있으면 카드에 이름을 쓰지 않는다 */
  nickname?: string
}

const { roles, experiment = null, periodEnd = '', nickname = '' } = defineProps<Props>()

const AXES = [
  { key: 'experienceScore', label: '해 본 정도', hint: '핵심 역량 기준' },
  { key: 'preferenceScore', label: '다시 하고 싶은 정도', hint: '체크아웃 기준' },
] as const

const title = computed(() => (nickname ? `${nickname}님의 직무 희망` : '직무 희망 카드'))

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
  <!-- 인쇄 높이 예산: RoleCardView 안쪽 여백 30mm + 카드 240mm = 270mm. 바깥 <main> 의 위·아래 여백(92px ≈ 24mm)은 printPage.ts 가 인쇄할 때 0 으로 둬서
       예산에 넣지 않는다. 이전에는 이 여백까지 합쳐 약 294mm 라 A4(297mm)에 3mm 만 남았고, 쪽 안쪽 높이가 그보다 조금만 낮아도(Letter 높이 279mm 등)
       카드가 통째로 2쪽으로 밀렸다. 쪽 안쪽 높이(100vh)가 더 낮으면 그에 맞춰 줄어든다. -->
  <article
    class="flex flex-col gap-6 rounded-lg border border-line-card bg-surface p-8 print:min-h-[min(240mm,calc(100vh_-_32mm))] print:break-inside-avoid"
    aria-labelledby="role-card-title"
  >
    <header class="flex items-start justify-between gap-4">
      <div class="flex min-w-0 flex-col gap-1">
        <h2 id="role-card-title" class="m-0 font-heading text-xl wrap-anywhere text-ink">
          {{ title }}
        </h2>
        <p v-if="periodEnd" class="m-0 text-label text-ink-soft">
          <time :datetime="periodEnd">{{ periodEnd }}</time> 기준
        </p>
      </div>
      <!-- 인쇄할 때는 쪽 머리글(RoleCardView)에 "Fitroute" 가 있어 같은 이름이 두 번 나오지 않게 숨긴다. 화면·캡처에서는 그대로 보인다. -->
      <span class="text-body-md font-bold text-primary-600 print:hidden">Fitroute</span>
    </header>

    <!-- 직무가 둘이면 넓은 화면에서 나란히, 좁은 화면(360px)에서는 위아래로 쌓인다. -->
    <div class="flex flex-wrap gap-5">
      <section
        v-for="{ role, hold, axes } in cards"
        :key="role.jobRoleId"
        class="print-exact flex min-w-0 flex-1 basis-60 flex-col gap-3.5 rounded-row bg-primary-50 p-5"
      >
        <h3 class="m-0 font-heading text-lg text-ink">{{ role.jobRoleName }}</h3>
        <dl class="m-0 flex flex-col gap-3">
          <div v-for="axis in axes" :key="axis.key" class="flex flex-col gap-1.5">
            <dt class="flex items-baseline gap-2 text-label text-ink-soft">
              {{ axis.label }}
              <span
                :class="
                  cn(
                    'font-bold text-ink',
                    axis.value === null ? 'text-label font-semibold text-ink-muted' : 'text-sm',
                  )
                "
              >
                {{ scoreText(axis.value) }}
                <small v-if="axis.value !== null" class="ml-1 text-xs font-normal text-ink-muted"
                  >/ 100</small
                >
              </span>
            </dt>
            <dd class="m-0">
              <span
                class="print-exact block h-2 overflow-hidden rounded-full bg-line-card"
                aria-hidden="true"
              >
                <span
                  v-if="axis.value !== null"
                  class="print-exact block h-full rounded-full bg-primary-600"
                  :style="{ width: widthOf(axis.value) }"
                />
              </span>
            </dd>
          </div>
        </dl>
        <p v-if="hold" class="m-0 text-xs text-ink-muted">{{ hold }}</p>
      </section>
    </div>

    <p
      v-if="experiment"
      class="print-exact m-0 flex flex-col gap-1.5 rounded-row bg-primary-50 p-5"
    >
      <span class="text-xs font-bold text-primary-600">해 본 실험</span>
      <span class="font-heading text-lg wrap-anywhere text-ink">{{ experiment.task }}</span>
      <span class="text-label text-ink-soft">
        {{ experiment.budgetMinutes }}분
        <template v-if="experiment.completedDate">
          · <time :datetime="experiment.completedDate">{{ experiment.completedDate }}</time> 완료
        </template>
        <template v-else> · 완료</template>
      </span>
    </p>

    <footer class="mt-auto text-xs text-ink-muted">
      직무를 고르기 위한 참고 값이에요. 직무 사이의 순위는 아니에요.
    </footer>
  </article>
</template>
