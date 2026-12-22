<script setup lang="ts">
import { RouterLink } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'
import type { WeekDay } from '@/utils/homeDates'

// 홈 "1분 체크아웃": 잉크색 카드. 이번 주 일~토 네모 칸(체크아웃한 날은 파랑 + 체크, 오늘은 흰 테두리), 연속 기록, 체크아웃 버튼.
interface Props {
  week: WeekDay[]
  streak: { current: number; longest: number }
  recordTo: { name: string }
  to: { name: string; params?: Record<string, string>; query?: Record<string, string> }
}

defineProps<Props>()
</script>

<template>
  <section class="flex min-w-0 flex-col gap-4.5 rounded-md bg-ink p-6 text-white lg:col-span-5">
    <div class="flex flex-col gap-1 border-b border-white/18 pb-3">
      <h2 class="font-heading text-title-sm">1분 체크아웃</h2>
      <p class="text-label text-white/70">오늘 한 일을 남기면 분석에 몰입도가 반영돼요</p>
    </div>
    <ul class="grid grid-cols-7 gap-1.5 sm:gap-2" aria-label="이번 주 체크아웃">
      <li v-for="day in week" :key="day.date" class="flex flex-col items-center gap-1.5">
        <span
          :class="
            cn(
              'flex h-11 w-full items-center justify-center rounded-chip border',
              day.checked
                ? 'border-primary-600 bg-primary-600'
                : day.isToday
                  ? 'border-white bg-white/12'
                  : 'border-white/18 bg-white/12',
            )
          "
        >
          <Transition enter-active-class="animate-draw">
            <BaseIcon v-if="day.checked" name="check" />
          </Transition>
        </span>
        <span :class="cn('text-micro', day.isToday ? 'font-bold text-white' : 'text-white/70')">
          {{ day.label }}
          <span class="sr-only">{{ day.checked ? '체크아웃함' : '체크아웃 없음' }}</span>
        </span>
      </li>
    </ul>
    <p class="text-micro text-white/70">체크아웃을 남긴 날 기준으로 표시돼요</p>
    <!-- 연속 기록 위젯: 체크아웃을 남긴 날(createdDate) 기준. 체크아웃의 날짜(doneDate)는 경험 날짜라 쓰지 않는다(D-6 A안). 최장은 홈이 받아 온 최근 체크아웃 범위 안의 값이다. -->
    <p v-if="streak.current > 0" class="text-label" data-testid="home-streak">
      연속 기록
      <b class="ml-1 font-component text-2xl tabular-nums">{{ streak.current }}일</b>
      <span v-if="streak.longest > streak.current" class="text-micro text-white/70">
        · 최장 {{ streak.longest }}일</span
      >
    </p>
    <p v-else class="text-label" data-testid="home-streak">
      연속 기록 0일 · 오늘 첫 기록을 남겨 보세요
      <RouterLink :to="recordTo" class="text-white underline underline-offset-2"
        >경험 기록하기</RouterLink
      >
    </p>
    <div class="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2">
      <BaseButton variant="inverse" :to="to">지금 체크아웃하기 →</BaseButton>
      <RouterLink
        class="inline-flex min-h-control items-center text-label font-bold text-white underline"
        :to="{ name: 'ChallengeList' }"
      >
        챌린지 보러 가기
      </RouterLink>
    </div>
  </section>
</template>
