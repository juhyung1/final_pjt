<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'
import type { MonthCount } from '@/utils/monthlyCounts'

// 월별 건수 막대(디자인 목업 v2 "월별 완료"). 막대 높이는 가장 많은 달을 기준으로 하고 건수를 막대 위에 적는다.
// 그림은 장식이고 같은 값을 화면 낭독기용 목록으로 읽는다. 마지막 막대(이번 달)만 진하게 칠한다.
interface Props {
  months: MonthCount[]
  unit?: string
}

const { months, unit = '건' } = defineProps<Props>()

const max = computed(() => Math.max(1, ...months.map((item) => item.count)))
</script>

<template>
  <div>
    <div class="flex h-36 items-end gap-2 border-b border-line-soft" aria-hidden="true">
      <div
        v-for="(item, i) in months"
        :key="item.month"
        class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
      >
        <span v-if="item.count" class="font-component text-xs text-ink-soft tabular-nums">{{
          item.count
        }}</span>
        <span
          :class="
            cn(
              'w-full max-w-8 animate-bar-rise rounded-t-sm motion-reduce:animate-none',
              i === months.length - 1 ? 'bg-primary-600' : 'bg-primary-300',
            )
          "
          :style="{ height: `${(item.count / max) * 80}%` }"
        />
      </div>
    </div>
    <div class="mt-1.5 flex gap-2" aria-hidden="true">
      <span
        v-for="item in months"
        :key="item.month"
        class="min-w-0 flex-1 text-center text-xs text-ink-muted"
        >{{ item.label }}</span
      >
    </div>
    <ul class="sr-only">
      <li v-for="item in months" :key="item.month">{{ item.label }} {{ item.count }}{{ unit }}</li>
    </ul>
  </div>
</template>
