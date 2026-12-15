<script setup lang="ts">
import { RouterLink } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'
import type { WeekDay } from '@/utils/homeDates'

// 홈 "1분 체크인"(Figma 파랑 카드 440): 이번 주 일~토 원(체크인한 날은 흰 원 + 체크), 연속 기록 칩, 체크인 버튼.
interface Props {
  week: WeekDay[]
  streak: { current: number; longest: number }
  recordTo: { name: string }
  to: { name: string; params?: Record<string, string>; query?: Record<string, string> }
}

defineProps<Props>()
</script>

<template>
  <section
    class="flex w-full flex-col gap-4.5 rounded-modal bg-primary-600 p-6 text-white lg:w-110"
    data-tour="home-checkin"
  >
    <div class="flex flex-col gap-1">
      <h2 class="font-heading text-title-card">1분 체크인</h2>
      <p class="text-label text-line-card">오늘 한 일을 남기면 분석에 몰입도가 반영돼요</p>
    </div>
    <ul
      class="flex justify-between gap-1.5 sm:justify-start sm:gap-2.5"
      aria-label="이번 주 체크인"
    >
      <li v-for="day in week" :key="day.date" class="flex flex-col items-center gap-1.5">
        <span
          :class="
            cn(
              'flex size-8 items-center justify-center rounded-full',
              day.checked ? 'bg-white text-primary-600' : 'bg-white/18',
            )
          "
        >
          <Transition enter-active-class="animate-draw">
            <BaseIcon v-if="day.checked" name="check" />
          </Transition>
        </span>
        <span :class="cn('text-micro', day.isToday ? 'font-bold text-white' : 'text-line-card')">
          {{ day.label }}
          <span class="sr-only">{{ day.checked ? '체크인함' : '체크인 없음' }}</span>
        </span>
      </li>
    </ul>
    <p class="text-micro text-line-card">체크인을 남긴 날 기준으로 표시돼요</p>
    <!-- 연속 기록 위젯: 체크인을 남긴 날(createdDate) 기준. 체크인의 날짜(doneDate)는 경험 날짜라 쓰지 않는다(D-6 A안). 최장은 홈이 받아 온 최근 체크인 범위 안의 값이다. -->
    <p v-if="streak.current > 0" class="text-label" data-testid="home-streak">
      연속 기록 <b class="text-title-card">{{ streak.current }}일</b>
      <span v-if="streak.longest > streak.current" class="text-micro text-line-card">
        · 최장 {{ streak.longest }}일</span
      >
    </p>
    <p v-else class="text-label" data-testid="home-streak">
      연속 기록 0일 · 오늘 첫 기록을 남겨 보세요
      <RouterLink :to="recordTo" class="underline underline-offset-2">경험 기록하기</RouterLink>
    </p>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <BaseButton variant="secondary" :to="to">지금 체크인하기 →</BaseButton>
      <RouterLink
        class="inline-flex min-h-control items-center text-label font-bold text-white underline"
        :to="{ name: 'ChallengeList' }"
      >
        챌린지 보러 가기
      </RouterLink>
    </div>
  </section>
</template>
