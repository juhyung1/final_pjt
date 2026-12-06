<script setup lang="ts">
// 하단: Figma "공통 / 하단 링크". 왼쪽 "© 연도 fitroute", 오른쪽 링크 4개(13px, ink-soft), 위쪽 선 1px.
// 확인 필요: 서비스 소개·이용약관·개인정보처리방침·문의하기는 화면·경로가 없어 글자만 둔다.
// S-01·S-19·S-20 은 Figma 에서 12/04 변형(공고 저작권 안내 한 줄)을 쓴다. 화면 단계에서 맞춘다.
const year = new Date().getFullYear()
const LINKS = ['서비스 소개', '이용약관', '개인정보처리방침', '문의하기']
</script>

<template>
  <footer class="border-t border-line bg-surface print:hidden">
    <div class="container flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4">
      <p class="text-label text-ink-soft">© {{ year }} fitroute</p>
      <ul class="flex flex-wrap gap-4 text-label text-ink-soft">
        <li v-for="link in LINKS" :key="link">{{ link }}</li>
      </ul>
    </div>
  </footer>
</template>
