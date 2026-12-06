<script setup lang="ts">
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

defineProps<Props>()
</script>

<template>
  <BaseCard title="기록 현황">
    <div class="flex min-w-0 flex-col gap-3">
      <p v-if="record.recordedDays === 0" class="flex flex-wrap gap-x-1">
        아직 기록한 날이 없어요.
      </p>
      <p v-else class="flex flex-wrap gap-x-1">
        <span>
          기록한 날 <strong>{{ record.recordedDays }}</strong
          >일
        </span>
        <span aria-hidden="true"> · </span>
        <span>
          최장 연속 <strong>{{ record.longestStreak }}</strong
          >일
        </span>
        <template v-if="record.currentStreak !== null">
          <span aria-hidden="true"> · </span>
          <span>
            현재 연속 <strong>{{ record.currentStreak }}</strong
            >일
          </span>
        </template>
      </p>
      <ChallengeRecordCalendar :weeks="weeks" :today="today" />
      <ChallengeBadgeRow :badges="record.badges" />
      <p v-if="record.futureCount > 0" class="text-sm text-ink-muted">
        오늘 이후 날짜의 인증 {{ record.futureCount }}건은 기록한 날과 연속에 세지 않아요.
      </p>
      <p class="text-sm text-ink-muted">
        같은 날 여러 번 인증해도 하루로 세요. 목표 횟수는 인증 건수 기준이에요.
      </p>
    </div>
  </BaseCard>
</template>
