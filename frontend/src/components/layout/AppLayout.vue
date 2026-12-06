<script setup lang="ts">
import { useRoute } from 'vue-router'
import AppFooter from './AppFooter.vue'
import AppHeader from './AppHeader.vue'

// meta.layout 'landing'(WF01)은 자기 헤더·푸터를 그리므로 공통 상단바·하단을 빼고 화면만 보여 준다.
const route = useRoute()
</script>

<template>
  <RouterView v-if="route.meta.layout === 'landing'" />
  <div v-else class="flex min-h-screen flex-col">
    <a
      href="#main"
      class="absolute -top-25 left-2 z-toast rounded-control bg-white px-3 py-2 text-sm font-semibold text-primary-600 focus:top-2"
    >
      본문으로 건너뛰기
    </a>
    <AppHeader />
    <main id="main" class="container flex-1 pt-9 pb-14">
      <RouterView />
    </main>
    <AppFooter />
  </div>
</template>
