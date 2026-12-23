<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { QUADRANT_HINTS, QUADRANT_NAMES } from '@/api/analyses'
import { placeLabels } from '@/api/quadrantLabels'
import BaseCard from '@/components/common/BaseCard.vue'
import { useSeenOnce } from '@/composables/useSeenOnce'
import type { AnalysisScore, Quadrant } from '@/types/analysis'
import { topRoleId } from '@/utils/analysisTop'
import { cn } from '@/utils/cn'
import AnalysisCardTitle from './AnalysisCardTitle.vue'
import QuadrantHoldList from './QuadrantHoldList.vue'

// S-10 4분면 카드. x = 해 본 정도, y = 다시 하고 싶은 정도(0~100), 점 = 직무. 그림은 Figma 처럼 712×370 안에
// 칸 네 개(왼쪽 34·위 6 여백)를 두고 점을 칸 안의 % 위치에 둔다. 두 축 값이 모두 있는 직무만 찍고,
// 보류(근거 부족)는 카드 아래 줄로 따로 보여 준다. 점과 보류 줄은 <button> 이라 키보드로 닿고, 누르면 select 로 직무 id 를 알린다.
interface Props {
  scores: AnalysisScore[]
  selectedId?: number | null
  /** 누를 수 없는 그림으로만 보인다(공유받은 화면) */
  readonly?: boolean
}

const { scores, selectedId = null, readonly = false } = defineProps<Props>()
defineEmits<{ (e: 'select', jobRoleId: number): void }>()

// 가로축 눈금(0~100). 점 위치(experienceScore %)와 같은 기준이다.
const X_TICKS = [0, 50, 100]

const plotted = computed(() => scores.filter((s) => s.plottable))
const held = computed(() => scores.filter((s) => !s.plottable))

// 점 색은 직무 순서대로 돌려 쓴다(Figma: 백엔드 blue-600, 프론트엔드 blue-400(primary-400), QA purple-300).
const DOT_COLORS = ['bg-primary-600', 'bg-primary-400', 'bg-purple-300', 'bg-indigo-500'] as const

// 칸마다 이름을 두고, 둘 다 높은 칸만 옅은 파랑이다(이름은 두 축의 높낮이를 사람 말로 옮긴 것: 확인 필요). 아래 두 칸은 이름을 칸 아래쪽에 둬서
// 이름이 그림의 위·아래 끝에만 있게 한다. 점은 그 사이에만 놓이므로 점수가 얼마든 이름과 겹치지 않는다.
const CELLS: { key: Quadrant; class: string }[] = [
  { key: 'EXPAND_EXPERIENCE', class: 'bg-surface' },
  { key: 'NEXT_CANDIDATE', class: 'bg-primary-50' },
  { key: 'LOW_PRIORITY', class: 'flex items-end bg-surface' },
  { key: 'CHECK_PREFERENCE', class: 'flex items-end bg-surface' },
]

// 가장 추천할 직무 하나는 점을 크게 하고 바깥 원으로 강조한다.
const topId = computed(() => topRoleId(scores))

// 점수가 비슷한 직무끼리 이름이 겹치지 않게, 점 자리의 실제 크기를 재서 이름 자리를 정한다(quadrantLabels.ts).
const area = ref<HTMLElement | null>(null)
const areaSize = ref({ width: 0, height: 0 })
// 처음 보일 때 점이 제자리에서 하나씩 나타나고, 그 뒤로는 커졌다 작아졌다 한다. 이름은 나타난 뒤 움직이지 않는다.
const isSeen = useSeenOnce(area)
const delayMs = (index: number) => Math.min(index, 6) * 80
const dotDelay = (index: number) => `${delayMs(index)}ms`
// 나타나는 움직임(0.4초)이 끝난 뒤 커졌다 작아지기를 시작한다.
const breatheDelay = (index: number) => `${delayMs(index)}ms, ${delayMs(index) + 400}ms`
let observer: ResizeObserver | undefined

function measure() {
  if (!area.value) return
  areaSize.value = { width: area.value.clientWidth, height: area.value.clientHeight }
}

onMounted(() => {
  measure()
  if (area.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    observer.observe(area.value)
  }
})
onBeforeUnmount(() => observer?.disconnect())

const labelPlaces = computed(() =>
  placeLabels(
    plotted.value.map((s) => ({
      name: s.jobRoleName,
      x: s.experienceScore ?? 0,
      y: s.preferenceScore ?? 0,
    })),
    areaSize.value.width,
    areaSize.value.height,
  ),
)

function label(score: AnalysisScore): string {
  const recommended = score.jobRoleId === topId.value ? ', 가장 추천하는 직무' : ''
  return `${score.jobRoleName}, 해 본 정도 ${score.experienceScore}, 다시 하고 싶은 정도 ${score.preferenceScore}${recommended}`
}
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <AnalysisCardTitle
        title="4분면"
        :hint="readonly ? '' : '점을 누르면 그 직무의 근거를 보여요'"
      />
    </template>

    <div class="relative h-92.5 w-full max-w-178" role="group" aria-label="직무 4분면 차트">
      <div class="absolute top-1.5 right-1.5 bottom-11 left-8.5">
        <div class="grid size-full grid-cols-2 grid-rows-2">
          <div
            v-for="cell in CELLS"
            :key="cell.key"
            :class="
              cn(
                'border border-line px-2.75 py-2.25 text-xs font-semibold text-ink-muted',
                cell.class,
              )
            "
          >
            <span class="text-ink">{{ QUADRANT_NAMES[cell.key] }}</span> ·
            {{ QUADRANT_HINTS[cell.key] }}
          </div>
        </div>
        <!-- 점 놓는 자리: 좌우 20px, 위아래는 칸 이름 높이만큼(한 줄 40px, 좁은 화면은 세 줄까지 72px) 들여서,
             값이 0·100 이어도 점과 직무 이름이 테두리나 칸 이름에 걸치지 않게 한다. 가운데(50)는 그대로다. -->
        <div ref="area" class="absolute inset-x-5 inset-y-18 sm:inset-y-10">
          <!-- 점 버튼: 누르기 쉽게 30px 영역을 잡고, 눈에 보이는 점은 그 안의 14px 이다. 고르면 바깥 원이 생긴다. -->
          <component
            :is="readonly ? 'div' : 'button'"
            v-for="(score, index) in plotted"
            :key="score.jobRoleId"
            :type="readonly ? undefined : 'button'"
            :role="readonly ? 'img' : undefined"
            :class="
              cn(
                'absolute flex size-7.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-transparent p-0',
                !readonly && 'cursor-pointer',
                score.jobRoleId === selectedId && 'bg-select-ring',
              )
            "
            :style="{
              left: `${score.experienceScore}%`,
              top: `${100 - (score.preferenceScore ?? 0)}%`,
            }"
            :aria-label="label(score)"
            :aria-pressed="readonly ? undefined : score.jobRoleId === selectedId"
            @click="!readonly && $emit('select', score.jobRoleId)"
          >
            <span
              :class="
                cn(
                  'size-3.5 rounded-full border-2 border-white motion-reduce:animate-none print:animate-none',
                  isSeen && 'animate-dot-breathe',
                  DOT_COLORS[index % DOT_COLORS.length],
                  score.jobRoleId === topId &&
                    'size-5 ring-2 ring-primary-600 ring-offset-1 [--dot-grow:1.25]',
                )
              "
              :style="{ animationDelay: breatheDelay(index) }"
              aria-hidden="true"
              data-testid="quadrant-dot"
            ></span>
            <span
              :class="
                cn(
                  'absolute max-w-28 -translate-y-1/2 truncate text-xs font-semibold text-ink print:animate-none',
                  isSeen && 'animate-dot-in',
                  score.jobRoleId === topId && 'max-w-36 font-bold text-primary-700',
                  labelPlaces[index].side === 'left' ? 'right-full -mr-0.75' : 'left-full -ml-0.75',
                  // 추천 점은 커졌을 때 이름을 가리지 않게 이름을 조금 더 띄운다
                  score.jobRoleId === topId &&
                    (labelPlaces[index].side === 'left' ? 'mr-0.75' : 'ml-0.75'),
                )
              "
              :style="{
                top: `calc(50% + ${labelPlaces[index].dy}px)`,
                animationDelay: dotDelay(index),
              }"
              :title="score.jobRoleName"
              aria-hidden="true"
            >
              {{ score.jobRoleName }}
            </span>
          </component>
        </div>
      </div>
      <p
        class="absolute top-1.5 bottom-11 left-1.5 flex w-4.5 items-center justify-center text-xs font-semibold text-ink-soft"
        aria-hidden="true"
      >
        <span class="-rotate-90 whitespace-nowrap">다시 하고 싶은 정도 →</span>
      </p>
      <!-- 가로 눈금 0·50·100: 점 놓는 자리(좌우 20px 안쪽)와 같은 폭에 놓아 점 위치와 눈금이 맞는다. -->
      <div class="absolute top-82 right-1.5 left-8.5 h-4" aria-hidden="true" data-testid="x-ticks">
        <div class="absolute inset-x-5 inset-y-0">
          <span
            v-for="tick in X_TICKS"
            :key="tick"
            class="absolute -translate-x-1/2 text-micro text-ink-faint"
            :style="{ left: `${tick}%` }"
          >
            {{ tick }}
          </span>
        </div>
      </div>
      <p class="absolute top-88 right-1.5 text-xs font-semibold whitespace-nowrap text-ink-soft">
        해 본 정도 →
      </p>
    </div>

    <p v-if="plotted.length === 0" class="rounded-md bg-surface-soft p-3 text-label text-ink-soft">
      아직 4분면에 찍을 수 있는 직무가 없어요. 아래 근거 부족 이유를 확인해 주세요.
    </p>

    <QuadrantHoldList :held="held" :selected-id="selectedId" @select="$emit('select', $event)" />
  </BaseCard>
</template>
