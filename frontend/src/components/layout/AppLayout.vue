<script setup lang="ts">
import AppFooter from './AppFooter.vue'
import AppHeader from './AppHeader.vue'
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <a
      href="#main"
      class="absolute -top-25 left-2 z-toast rounded-control bg-white px-3 py-2 text-body-sm font-semibold text-primary focus:top-2"
    >
      본문으로 건너뛰기
    </a>
    <AppHeader />
    <main id="main" class="container flex-1 py-6">
      <RouterView />
    </main>
    <AppFooter />
  </div>
</template>
