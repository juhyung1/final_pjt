<script setup lang="ts">
import { computed, ref } from 'vue'
import { seoulToday } from '@/api/challengeStreak'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseMonthBars from '@/components/common/BaseMonthBars.vue'
import { useCompetencyMarks } from '@/features/experience/composables/useCompetencyMarks'
import type { Experience } from '@/types/experience'
import { monthlyCounts, monthSpan } from '@/utils/monthlyCounts'
import { titlesByDate } from '../dayTitles'
import { buildGrass, GRASS_WEEKS, grassTotal, previousEnd, shiftWeeks } from '../grass'
import ActivityGrass from './ActivityGrass.vue'
import DayExperiences from './DayExperiences.vue'

// 진행 기록 "활동 기록" 탭: 왼쪽 기록 잔디, 오른쪽 월별 건수, 아래에 고른 날의 경험. 예전 기록은 6개월씩 옮겨 본다.
interface Props {
  experiences: Experience[]
}

const { experiences } = defineProps<Props>()
const { marks } = useCompetencyMarks()
const today = seoulToday()
const dates = computed(() => experiences.map((item) => item.doneDate))
const titles = computed(() => titlesByDate(experiences))
const latest = computed(() => dates.value.reduce((max, date) => (date > max ? date : max), ''))
const earliest = computed(() => dates.value.reduce((min, date) => (date < min ? date : min), today))

// 최근 6개월에 기록이 없으면 마지막 기록이 있는 기간부터 연다
const isLatestVisible = grassTotal(buildGrass(dates.value, today)) > 0 || !latest.value
const end = ref(isLatestVisible ? today : latest.value)
const selected = ref(latest.value > today ? '' : latest.value)

const weeks = computed(() => buildGrass(dates.value, end.value))
const total = computed(() => grassTotal(weeks.value))
const start = computed(() => weeks.value[0]?.days[0]?.date ?? end.value)
// 막대는 잔디와 같은 날짜만 센다. 그래야 막대의 합이 "기록 N건"과 같다(26주가 일곱 달에 걸치면 막대도 7개다).
const months = computed(() =>
  monthlyCounts(
    dates.value.filter((date) => date >= start.value && date <= end.value),
    end.value,
    monthSpan(start.value, end.value),
  ),
)
const hasEarlier = computed(() => earliest.value < start.value)
const dayItems = computed(() => experiences.filter((item) => item.doneDate === selected.value))

function showEarlier() {
  end.value = previousEnd(weeks.value, end.value)
}
function showLater() {
  const next = shiftWeeks(end.value, GRASS_WEEKS)
  end.value = next > today ? today : next
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <BaseCard class="min-w-0">
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <h2 class="font-heading text-title-sm text-ink">기록 {{ total }}건</h2>
            <div class="flex items-center gap-2">
              <span class="text-xs text-ink-muted">{{
                end === today ? '최근 6개월' : `${end}까지 6개월`
              }}</span>
              <BaseButton variant="secondary" size="sm" :disabled="!hasEarlier" @click="showEarlier"
                >이전</BaseButton
              >
              <BaseButton variant="secondary" size="sm" :disabled="end === today" @click="showLater"
                >다음</BaseButton
              >
            </div>
          </div>
        </template>
        <ActivityGrass
          :weeks="weeks"
          :titles="titles"
          is-selectable
          :selected="selected"
          @select="selected = $event"
        />
      </BaseCard>
      <BaseCard title="월별 기록">
        <BaseMonthBars :months="months" />
      </BaseCard>
    </div>
    <DayExperiences v-if="selected" :date="selected" :items="dayItems" :marks="marks" />
  </div>
</template>
