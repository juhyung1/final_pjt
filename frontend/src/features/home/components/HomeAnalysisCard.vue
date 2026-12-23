<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import type { AnalysisHistoryItem } from '@/types/analysis'
import { cn } from '@/utils/cn'
import { buildHomeTrend, TREND_MAX_DAYS } from '../homeTrend'
import HomeTrendChart from './HomeTrendChart.vue'

// 홈 "내 직무 분석"(디자인 목업 v2): 분석할 때마다 저장된 "해 본 정도" 점수를 직무별 선으로 잇는다.
// 주간은 최근 7일, 월간은 최근 30일이다. 분석이 없으면 첫 기록 안내를 보인다.
interface Props {
  history: AnalysisHistoryItem[]
  today: string
  /** 분석 이력을 불러오는 중이면 이력이 있을 때의 크기로 자리를 잡는다. */
  loading?: boolean
}

const { history, today, loading = false } = defineProps<Props>()

const PERIODS = [
  { value: 7, label: '주간' },
  { value: TREND_MAX_DAYS, label: '월간' },
]
// 흰 바탕에서 색각 이상까지 구분되는지 확인한 조합이다. 이름과 점수를 늘 함께 적어 색만으로 구분하지 않는다.
const COLORS = ['text-primary-600', 'text-coral-600', 'text-purple-300', 'text-amber-600']

const days = ref(TREND_MAX_DAYS)
const trend = computed(() => buildHomeTrend(history, today, days.value))
const deltaText = (delta: number) => (delta > 0 ? `+${delta}` : String(delta))
</script>

<template>
  <BaseCard radius="lg" gap="loose" class="min-w-0 lg:col-span-7">
    <template #header>
      <div class="flex min-h-10 items-center justify-between gap-3 border-b border-line pb-3">
        <h2 class="font-heading text-title-sm text-ink">내 직무 분석</h2>
        <BaseToggleGroup
          v-if="history.length || loading"
          v-model="days"
          :options="PERIODS"
          label="그래프 기간"
          size="sm"
        />
      </div>
    </template>
    <!-- 그래프(축 날짜 포함) · 점수 범례 · "분석 보기" 줄 -->
    <BaseSkeletonArea v-if="loading && !history.length" class="flex flex-col gap-4.5">
      <BaseSkeleton size-class="h-50 w-full sm:h-58" />
      <BaseSkeleton size-class="h-25 w-full sm:h-11" />
      <BaseSkeleton size-class="h-5 w-12 self-end" />
    </BaseSkeletonArea>
    <template v-else-if="history.length">
      <HomeTrendChart v-if="trend.dates.length" :trend="trend" :colors="COLORS" />
      <p v-else class="flex h-50 items-center justify-center text-label text-ink-soft">
        최근 {{ days }}일 동안 한 분석이 없어요.
      </p>
      <ul class="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4" aria-label="직무별 최근 점수">
        <li v-for="(series, i) in trend.series" :key="series.id" class="flex min-w-0 flex-col">
          <span class="flex items-center gap-1.5 text-xs text-ink-soft">
            <span :class="cn('h-0.5 w-3 shrink-0 bg-current', COLORS[i])" aria-hidden="true" />
            <span class="truncate">{{ series.name }}</span>
          </span>
          <span class="flex items-baseline gap-1.5">
            <b
              :class="
                cn(
                  'font-component tabular-nums',
                  series.latest === null ? 'text-sm text-ink-soft' : 'text-xl text-ink',
                )
              "
              >{{ series.latest ?? '근거 부족' }}</b
            >
            <span
              v-if="series.delta !== null"
              :class="
                cn(
                  'font-component text-xs font-semibold tabular-nums',
                  series.delta > 0 ? 'text-primary-600' : 'text-ink-soft',
                )
              "
              >{{ deltaText(series.delta) }}</span
            >
          </span>
        </li>
      </ul>
      <RouterLink class="self-end text-label text-primary-600" :to="{ name: 'Analysis' }">
        분석 보기
      </RouterLink>
    </template>
    <template v-else>
      <p class="text-label text-ink-soft">
        기록이 쌓이면 직무별로 해 본 정도와 다시 하고 싶은 정도를 보여 드려요.
      </p>
      <div>
        <BaseButton variant="secondary" :to="{ name: 'ExperienceNew' }">경험 기록하기</BaseButton>
      </div>
    </template>
  </BaseCard>
</template>
