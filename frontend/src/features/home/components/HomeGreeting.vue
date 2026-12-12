<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'

// S-05 위쪽 인사: 작은 날짜 줄, 큰 인사 제목, 설명 한 줄, 오른쪽에 빠른 실행 버튼 둘.
// 기록이 아직 없는 첫 방문이면 인사가 "반가워요! 경험 하나로 시작해 볼까요?" 로 바뀐다(S-05 · 첫 방문).
interface Props {
  nickname: string
  dateLabel: string
  firstVisit: boolean
  checkinTo: { name: string; params?: Record<string, string>; query?: Record<string, string> }
}

const { nickname, firstVisit } = defineProps<Props>()
const title = computed(() =>
  firstVisit
    ? '반가워요! 경험 하나로 시작해 볼까요?'
    : `${nickname}님, 오늘도 한 걸음 실험해 볼까요?`,
)
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="flex min-w-0 flex-col gap-2">
      <p class="text-label font-bold text-primary-800">홈 · {{ dateLabel }}</p>
      <h1 class="font-heading text-greeting text-ink max-sm:text-display">{{ title }}</h1>
      <p class="text-md text-ink-soft">
        기록하고, 실험하고, 맞는 공고까지. 오늘 할 일을 한곳에 모았어요.
      </p>
    </div>
    <div class="flex gap-2" data-tour="home-actions">
      <BaseButton variant="secondary" :to="{ name: 'ExperienceNew' }">경험 기록하기</BaseButton>
      <BaseButton :to="checkinTo">체크인 시작</BaseButton>
    </div>
  </header>
</template>
