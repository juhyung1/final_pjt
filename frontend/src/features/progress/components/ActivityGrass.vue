<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from 'vue'
import BaseHoverTip from '@/components/common/BaseHoverTip.vue'
import { cn } from '@/utils/cn'
import { dateLabel, dayTip, type GrassDay, type GrassLevel, type GrassWeek } from '../grass'

// 기록 잔디(12/23): 하루가 칸 하나이고 그날 남긴 경험 기록이 많을수록 진하다. 진행 기록과 마이페이지가 같이 쓴다.
// 좁은 화면은 줄을 가로로 밀어 보고, 처음에는 최근 쪽(오른쪽 끝)이 보인다.
// 칸은 왼쪽 주부터 차례로 나타나고(움직임 줄이기면 없음), 마우스나 키보드 초점이 가면 그날 기록이 말풍선으로 뜬다.
interface Props {
  weeks: GrassWeek[]
  /** 칸을 12px로 작게 고정한다(마이페이지). 휴대폰에서는 6개월이 잘리지 않게 너비에 맞춰 더 줄인다. 주지 않으면 너비에 맞춰 24px까지 커진다(진행 기록) */
  isCompact?: boolean
  /** 주면 기록이 있는 칸을 눌러 그날을 고를 수 있다 */
  isSelectable?: boolean
  selected?: string
  /** 날짜 → 그날 기록 제목(말풍선) */
  titles?: ReadonlyMap<string, string[]>
}

const {
  weeks,
  isCompact = false,
  isSelectable = false,
  selected = '',
  titles = undefined,
} = defineProps<Props>()
defineEmits<{ (e: 'select', date: string): void }>()

const LEVEL_CLASSES: Record<GrassLevel, string> = {
  0: 'bg-neutral-200',
  1: 'bg-primary-100',
  2: 'bg-primary-400',
  3: 'bg-primary-600',
  4: 'bg-primary-800',
}
const LEVELS: GrassLevel[] = [0, 1, 2, 3, 4]
const CELL =
  'block aspect-square w-full rounded-[3px] animate-cell-in motion-reduce:animate-none hover:ring-1 hover:ring-ink-faint'
const WEEK_DELAY_MS = 22
const DAY_DELAY_MS = 8
const WEEKDAYS = ['', '월', '', '수', '', '금', '']

const tipOf = (day: GrassDay) => dayTip(dateLabel(day.date), day.count, titles?.get(day.date))
const delayOf = (week: number, day: number) => ({
  animationDelay: `${week * WEEK_DELAY_MS + day * DAY_DELAY_MS}ms`,
})

const scroller = useTemplateRef<HTMLElement>('scroller')
function showLatest() {
  if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth
}
onMounted(showLatest)
watch(() => weeks, showLatest, { flush: 'post' })
</script>

<template>
  <BaseHoverTip
    :class="cn('flex min-w-0 flex-col gap-2', isCompact && 'w-full max-w-full md:w-fit')"
  >
    <div ref="scroller" class="overflow-x-auto pb-1" role="group" aria-label="날짜별 기록 수">
      <div
        :class="
          cn('flex', isCompact ? 'w-full gap-0.5 md:w-max md:gap-0.75' : 'w-full min-w-123 gap-1')
        "
      >
        <div
          :class="
            cn(
              'flex w-5 shrink-0 flex-col text-xs text-ink-muted',
              isCompact ? 'mt-4.5 gap-0.5 md:mt-4.75 md:gap-0.75' : 'mt-5 gap-1',
            )
          "
          aria-hidden="true"
        >
          <span
            v-for="(day, i) in WEEKDAYS"
            :key="i"
            class="flex min-h-0 flex-1 items-center leading-none"
            >{{ day }}</span
          >
        </div>
        <div
          v-for="(week, w) in weeks"
          :key="week.days[0]?.date"
          :class="
            cn(
              'flex flex-col',
              isCompact
                ? 'min-w-0 flex-1 gap-0.5 md:w-3 md:flex-none md:gap-0.75'
                : 'max-w-6 min-w-0 flex-1 gap-1',
            )
          "
        >
          <span class="h-4 text-xs whitespace-nowrap text-ink-muted" aria-hidden="true">{{
            week.label
          }}</span>
          <template v-for="(day, i) in week.days" :key="day?.date ?? i">
            <span v-if="!day" class="block aspect-square w-full" />
            <button
              v-else-if="isSelectable && day.count"
              type="button"
              :class="
                cn(
                  CELL,
                  'cursor-pointer',
                  LEVEL_CLASSES[day.level],
                  day.date === selected && 'ring-2 ring-ink ring-offset-1',
                )
              "
              :data-tip="tipOf(day)"
              :style="delayOf(w, i)"
              :aria-label="`${dateLabel(day.date)} ${day.count}건`"
              :aria-pressed="day.date === selected"
              @click="$emit('select', day.date)"
            />
            <span
              v-else
              :class="cn(CELL, LEVEL_CLASSES[day.level])"
              :data-tip="tipOf(day)"
              :style="delayOf(w, i)"
              :aria-hidden="day.count ? undefined : 'true'"
              :role="day.count ? 'img' : undefined"
              :tabindex="day.count ? 0 : undefined"
              :aria-label="day.count ? `${dateLabel(day.date)} ${day.count}건` : undefined"
            />
          </template>
        </div>
      </div>
    </div>
    <p class="flex items-center gap-1 self-end text-xs text-ink-muted" aria-hidden="true">
      적음
      <span
        v-for="level in LEVELS"
        :key="level"
        :class="cn('size-3.5 rounded-[3px]', LEVEL_CLASSES[level])"
      />
      많음
    </p>
  </BaseHoverTip>
</template>
