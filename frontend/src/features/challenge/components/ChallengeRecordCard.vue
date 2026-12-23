<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ChallengeBadgeRow from '@/components/challenge/ChallengeBadgeRow.vue'
import ChallengeRecordCalendar from '@/components/challenge/ChallengeRecordCalendar.vue'
import type { CalendarWeek, StreakSummary } from '@/types/challenge'

// S-27 "기록 현황" 카드(JL13): 기록한 날·연속 일수, 기간 달력, 배지.
interface Props {
  record: StreakSummary
  weeks: CalendarWeek[]
  today: string
}

const { record } = defineProps<Props>()

const stats = computed(() =>
  [
    { label: '기록한 날', days: record.recordedDays },
    { label: '최장 연속', days: record.longestStreak },
    { label: '현재 연속', days: record.currentStreak }, // 진행 중이 아니면 null 이라 뺀다
  ].filter((stat) => stat.days !== null),
)
</script>

<template>
  <BaseCard title="기록 현황">
    <div class="flex min-w-0 flex-col gap-3">
      <dl class="flex gap-6">
        <div v-for="stat in stats" :key="stat.label" class="flex flex-col-reverse">
          <dt class="text-xs text-ink-muted">{{ stat.label }}</dt>
          <dd class="font-heading text-xl text-ink tabular-nums">
            {{ stat.days }}<span class="ml-0.5 text-sm">일</span>
          </dd>
        </div>
      </dl>
      <ChallengeRecordCalendar :weeks="weeks" :today="today" />
      <ChallengeBadgeRow :badges="record.badges" />
      <p v-if="record.futureCount > 0" class="text-xs text-ink-muted">
        오늘 이후 날짜의 인증 {{ record.futureCount }}건은 기록한 날과 연속에 세지 않아요.
      </p>
      <p class="text-xs text-ink-muted">
        같은 날 여러 번 인증해도 하루로 세요. 목표 횟수는 인증 건수 기준이에요.
      </p>
    </div>
  </BaseCard>
</template>
