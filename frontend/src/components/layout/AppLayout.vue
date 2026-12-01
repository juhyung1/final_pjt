<script setup>
import AppHeader from './AppHeader.vue'
</script>

<template>
  <a href="#main" class="skip-link">본문으로 건너뛰기</a>
  <AppHeader />
  <main id="main" class="container layout__main">
    <RouterView />
  </main>
</template>

<style scoped>
.layout__main {
  padding-block: var(--space-6);
}

.skip-link {
  position: absolute;
  left: var(--space-2);
  top: -100px;
  z-index: var(--z-toast);
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface);
  border-radius: var(--radius-md);
}

.skip-link:focus {
  top: var(--space-2);
}
</style>
