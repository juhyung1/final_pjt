<script setup lang="ts">
import { computed } from 'vue'

// S-05 위쪽 인사: 큰 인사 제목, 설명 한 줄. 빠른 실행 버튼은 두지 않는다(경험 기록·체크아웃은 카드와 헤더에서 한다).
// 기록이 아직 없는 첫 방문이면 인사가 "반가워요! 경험 하나로 시작해 볼까요?" 로 바뀐다(S-05 · 첫 방문).
interface Props {
  nickname: string
  firstVisit: boolean
}

const { nickname, firstVisit } = defineProps<Props>()
const title = computed(() =>
  firstVisit
    ? '반가워요! 경험 하나로 시작해 볼까요?'
    : `${nickname}님, 오늘도 한 걸음 실험해 볼까요?`,
)
</script>

<template>
  <!-- 제목 줄은 BasePageHeader 와 같은 모양이다(큰 제목 + 아래 잉크 선) -->
  <header class="mb-2 flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-6">
    <div class="flex min-w-0 flex-col gap-2.5">
      <h1 class="font-heading text-greeting text-ink">{{ title }}</h1>
      <p class="text-md text-ink-soft">
        기록하고, 실험하고, 맞는 공고까지. 오늘 할 일을 한곳에 모았어요.
      </p>
    </div>
  </header>
</template>
