<script setup>
import AppHeader from '@/components/common/AppHeader.vue'
</script>

<template>
  <AppHeader />
  <main class="page">
    <RouterView />
  </main>
  <footer class="app-footer">
    <div class="inner">
      <span class="name">제철 한 상</span>
      <span>이달의 제철 재료로 차리는 오늘의 한 상</span>
      <span class="muted">SSAFY 16기 최종 관통 프로젝트</span>
    </div>
  </footer>
</template>

<style scoped>
.app-footer {
  border-top: 1px solid var(--line);
  background: var(--surface-2);
  font-size: 0.85rem;
  color: var(--muted);
}
.inner {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 1rem;
  align-items: baseline;
  max-width: 1160px;
  margin: 0 auto;
  padding: 1.25rem;
}
.name {
  font-family: var(--font-serif);
  font-weight: 700;
  color: var(--text);
}
</style>
