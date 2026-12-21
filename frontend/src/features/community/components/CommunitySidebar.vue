<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import MyActivityCard from './MyActivityCard.vue'
import PopularPostsCard from './PopularPostsCard.vue'

// S-23 커뮤니티 사이드바 (12/21 QA). 넓은 화면은 목록 오른쪽, 좁은 화면은 목록 아래에 놓인다.
// 인기글은 누구나, 내 활동은 로그인했을 때만 보인다.
const auth = useAuthStore()
</script>

<template>
  <aside class="flex flex-col gap-4" aria-label="인기글과 내 활동">
    <PopularPostsCard />
    <MyActivityCard v-if="auth.isLoggedIn" />
  </aside>
</template>
