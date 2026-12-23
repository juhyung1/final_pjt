<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'
import type { MonthCount } from '@/utils/monthlyCounts'
import BaseHoverTip from './BaseHoverTip.vue'

// 월별 건수 막대(디자인 목업 v2 "월별 완료"). 건수를 막대 위에 적는다.
// 막대 높이는 가장 많은 달을 기준으로 하되 눈금의 끝을 적어도 5건으로 둔다. 1건뿐인 달이 끝까지 찬 막대로 보이지 않는다.
// 막대는 왼쪽부터 차례로 자란다(움직임 줄이기면 없음). 달마다 마우스나 키보드 초점으로 말풍선이 뜨고 낭독기도 같은 값을 읽는다.
// 마지막 막대(이번 달)만 진하게 칠한다.
interface Props {
  months: MonthCount[]
  unit?: string
}

const { months, unit = '건' } = defineProps<Props>()

const STAGGER_MS = 70
const fullLabel = ({ month }: MonthCount) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`

const MIN_SCALE = 5
const max = computed(() => Math.max(MIN_SCALE, ...months.map((item) => item.count)))
</script>

<template>
  <BaseHoverTip>
    <div class="flex h-36 items-end gap-1.5 border-b border-line-soft">
      <div
        v-for="(item, i) in months"
        :key="item.month"
        class="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
        role="img"
        tabindex="0"
        :aria-label="`${fullLabel(item)} ${item.count}${unit}`"
        :data-tip="`${fullLabel(item)}\n${item.count}${unit}`"
      >
        <span v-if="item.count" class="font-component text-xs text-ink-soft tabular-nums">{{
          item.count
        }}</span>
        <span
          :class="
            cn(
              'w-full max-w-8 animate-bar-rise rounded-t-sm transition-opacity duration-fast group-hover:opacity-80 motion-reduce:animate-none',
              i === months.length - 1 ? 'bg-primary-600' : 'bg-primary-300',
            )
          "
          :style="{
            height: `${(item.count / max) * 80}%`,
            animationDelay: `${i * STAGGER_MS}ms`,
          }"
        />
      </div>
    </div>
    <div class="mt-1.5 flex gap-1.5" aria-hidden="true">
      <span
        v-for="item in months"
        :key="item.month"
        class="flex min-w-0 flex-1 justify-center text-xs whitespace-nowrap text-ink-muted"
        >{{ item.label }}</span
      >
    </div>
  </BaseHoverTip>
</template>
