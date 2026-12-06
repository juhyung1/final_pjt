<script setup lang="ts">
import type { Home } from '@/types/home'
import HomeExperimentCard from './HomeExperimentCard.vue'
import HomeRecentCard from './HomeRecentCard.vue'

// Figma 홈에 없는 기존 카드(최근 기록·시작 전 실험·회고할 실험)를 "바로가기" 아래에 둔다(임시 제작, (A)).
// 내용이 있는 카드만 보이므로 기록이 없는 첫 방문 화면은 Figma 와 같다.
interface Props {
  home: Home
}

defineProps<Props>()
</script>

<template>
  <div
    v-if="
      home.recentExperiences.length ||
      home.ongoingExperiments.length ||
      home.retroExperiments.length
    "
    class="grid grid-cols-1 items-start gap-4 lg:grid-cols-3"
  >
    <HomeRecentCard v-if="home.recentExperiences.length" :items="home.recentExperiences" />
    <HomeExperimentCard
      v-if="home.ongoingExperiments.length"
      kind="planned"
      :items="home.ongoingExperiments"
    />
    <HomeExperimentCard
      v-if="home.retroExperiments.length"
      kind="retro"
      :items="home.retroExperiments"
    />
  </div>
</template>
