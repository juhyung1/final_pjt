<script setup lang="ts">
// 실시간 공공기관 공고의 알림 상자("최신이 아닐 수 있어요", "지금 목록에 없는 공고"). 목록과 상세가 함께 쓴다.
</script>

<template>
  <p
    class="rounded-row border border-notice-line bg-warning-50 px-4 py-3 text-sm text-warning-600"
    role="status"
  >
    <slot />
  </p>
</template>
