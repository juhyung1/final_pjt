<script setup lang="ts">
// 공통 푸터. Figma 최종 화면의 푸터 문구·링크(약관·문의 등)를 확인하지 못해 서비스 이름과 저작권 한 줄만 둔다.
// 확인 필요: 푸터에 들어갈 문구·링크와 서비스 이름(직무실험실 / fitroute).
const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-line-card bg-white">
    <div class="container flex flex-wrap items-center justify-between gap-2 py-6">
      <p class="font-heading text-body-sm font-bold text-ink-soft">직무실험실</p>
      <p class="text-caption text-ink-muted">© {{ year }} 직무실험실</p>
    </div>
  </footer>
</template>
