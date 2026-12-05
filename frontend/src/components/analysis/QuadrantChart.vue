<script setup lang="ts">
import { computed } from 'vue'
import { holdReasonText, QUADRANTS, scoreText } from '@/api/analyses'
import type { AnalysisScore, QuadrantTone } from '@/types/analysis'
import { cn } from '@/utils/cn'

// S-10 4분면. x = 해본 정도, y = 다시 하고 싶은 정도(0~100), 점 = 직무.
// 두 축 값이 모두 있는 직무만 찍고, 보류(근거 부족)는 아래 목록에 따로 보여 준다.
// 점은 <button> 이라 키보드로 닿고, 누르면 select 로 직무 id 를 알린다.
interface Props {
  scores: AnalysisScore[]
  selectedId?: number | null
}

const { scores, selectedId = null } = defineProps<Props>()
defineEmits<{ (e: 'select', jobRoleId: number): void }>()

const plotted = computed(() =>
  scores
    .filter((s) => s.plottable)
    .map((score) => ({
      score,
      tone: score.quadrant ? QUADRANTS[score.quadrant].tone : ('neutral' as const),
    })),
)
const held = computed(() => scores.filter((s) => !s.plottable))

// 점 색은 4분면 이름의 tone 을 토큰 색으로 바꾼다.
const DOT_CLASSES: Record<QuadrantTone, string> = {
  primary: 'bg-primary',
  success: 'bg-success-ink',
  warning: 'bg-notice-ink',
  neutral: 'bg-ink-muted',
}

// 칸 배경과 이름 위치. 위쪽 두 칸은 아래 가로 점선, 왼쪽 두 칸은 오른쪽 세로 점선을 가진다.
const CELLS = [
  { key: 'EXPAND_EXPERIENCE', class: 'bg-success-soft border-r border-b' },
  { key: 'NEXT_CANDIDATE', class: 'justify-end bg-primary-soft border-b' },
  { key: 'LOW_PRIORITY', class: 'items-end bg-surface-soft border-r' },
  { key: 'CHECK_PREFERENCE', class: 'items-end justify-end bg-notice-soft' },
] as const

// 오른쪽 절반의 점은 이름을 왼쪽에 둬서 차트 밖으로 나가지 않게 한다.
const labelOnLeft = (score: AnalysisScore) => (score.experienceScore ?? 0) > 55

function label(score: AnalysisScore): string {
  return `${score.jobRoleName}, 해본 정도 ${scoreText(score.experienceScore)}, 다시 하고 싶은 정도 ${scoreText(score.preferenceScore)}`
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-2">
    <p class="text-body-sm text-ink-muted">↑ 다시 하고 싶은 정도</p>

    <!-- 가장자리에 찍힌 점이 잘리지 않게 바깥 여백(m-3)을 둔다. -->
    <div
      class="relative m-3 grid aspect-square grid-cols-2 grid-rows-2 border border-line bg-white md:aspect-16/10"
      role="group"
      aria-label="직무 4분면 차트"
    >
      <div
        v-for="cell in CELLS"
        :key="cell.key"
        :class="
          cn(
            'pointer-events-none flex border-dashed border-line p-2 text-caption font-semibold text-ink-soft',
            cell.class,
          )
        "
      >
        <span>{{ QUADRANTS[cell.key].label }}</span>
      </div>

      <!-- 점 버튼: 누르기 쉽게 28px 영역을 잡고, 눈에 보이는 점은 그 안의 16px 이다. -->
      <button
        v-for="{ score, tone } in plotted"
        :key="score.jobRoleId"
        type="button"
        class="absolute flex size-7 -translate-x-1/2 translate-y-1/2 cursor-pointer items-center justify-center border-0 bg-transparent p-0"
        :style="{ left: `${score.experienceScore}%`, bottom: `${score.preferenceScore}%` }"
        :aria-label="label(score)"
        :aria-pressed="score.jobRoleId === selectedId"
        @click="$emit('select', score.jobRoleId)"
      >
        <span
          :class="
            cn(
              'size-4 rounded-full border-2 border-white',
              DOT_CLASSES[tone],
              score.jobRoleId === selectedId && 'outline-2 outline-offset-2 outline-ink',
            )
          "
          aria-hidden="true"
        ></span>
        <span
          :class="
            cn(
              'absolute top-1/2 -translate-y-1/2 rounded-control bg-white px-1 text-caption whitespace-nowrap text-ink',
              labelOnLeft(score) ? 'right-full' : 'left-full',
            )
          "
          aria-hidden="true"
        >
          {{ score.jobRoleName }}
        </span>
      </button>
    </div>

    <p class="text-right text-body-sm text-ink-muted">해본 정도 →</p>

    <p
      v-if="plotted.length === 0"
      class="rounded-row bg-surface-soft p-3 text-body-sm text-ink-muted"
    >
      아직 4분면에 찍을 수 있는 직무가 없어요. 아래 보류 이유를 확인해 주세요.
    </p>

    <section v-if="held.length" class="mt-2" aria-labelledby="hold-title">
      <h3 id="hold-title" class="text-body-md font-bold text-ink">보류</h3>
      <p class="text-body-sm text-ink-muted">근거가 부족해서 4분면에 찍지 않았어요.</p>
      <ul class="mt-2 flex flex-col gap-2">
        <li v-for="score in held" :key="score.jobRoleId">
          <button
            type="button"
            :class="
              cn(
                'flex w-full cursor-pointer flex-col gap-1 rounded-row border border-line bg-surface-soft p-3 text-left hover:bg-chip-neutral',
                score.jobRoleId === selectedId && 'border-ink',
              )
            "
            :aria-pressed="score.jobRoleId === selectedId"
            @click="$emit('select', score.jobRoleId)"
          >
            <span class="font-semibold text-ink">{{ score.jobRoleName }}</span>
            <span class="text-body-sm text-ink-muted">{{ holdReasonText(score.holdReason) }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
