<script setup>
import { useRoute } from 'vue-router'
const route = useRoute()
</script>

<template>
  <section>
    <h1>{{ route.meta.title }}</h1>
    <p class="muted">아직 구현 전인 화면입니다. 담당 기능 브랜치에서 이 라우트의 component를 실제 View로 바꿔 주세요.</p>
    <p class="muted">경로: <code>{{ route.fullPath }}</code></p>
  </section>
</template>
