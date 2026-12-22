<script setup lang="ts">
import { CHAPTERS } from '../welcomeContent'
import ChapterPanel from './ChapterPanel.vue'

// 일곱 챕터는 각각 화면 높이 이상의 보통 구간이다. 화면 고정이나 전환 효과 없이 스크롤하면 다음 챕터가 올라온다.
</script>

<template>
  <section id="flow" aria-labelledby="flow-title">
    <h2 id="flow-title" class="sr-only">Fitroute의 일곱 단계</h2>
    <ChapterPanel
      v-for="(chapter, i) in CHAPTERS"
      :key="chapter.key"
      :chapter="chapter"
      :even="i % 2 === 1"
      :total="CHAPTERS.length"
    />
  </section>
</template>
