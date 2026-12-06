<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

// 하단: Figma "공통 / 하단 링크". 왼쪽 "© 연도 fitroute", 오른쪽 링크 4개(13px, ink-soft), 위쪽 선 1px.
// 확인 필요: 서비스 소개·이용약관·개인정보처리방침·문의하기는 화면·경로가 없어 글자만 둔다.
// 경험 기록 작성(S-07)·로그인(S-01)·공고(S-19·S-20)는 Figma 에서 12/04 변형("공통 하단 · 12/04 결정 반영", 높이 50,
// 가운데 정렬 저작권 안내 한 줄)을 쓴다. 라우트 meta.footer 가 'notice' 인 화면이 그렇다.
const route = useRoute()
const isNotice = computed(() => route.meta.footer === 'notice')
const year = new Date().getFullYear()
const LINKS = ['서비스 소개', '이용약관', '개인정보처리방침', '문의하기']
</script>

<template>
  <footer class="border-t border-line bg-surface print:hidden">
    <p
      v-if="isNotice"
      class="container flex min-h-12.5 items-center justify-center py-6 text-center font-component text-xs text-text-muted"
    >
      © {{ year }} fitroute · 채용 공고 정보의 저작권은 각 출처에 있으며, 공고마다 원문 링크를
      표시합니다
    </p>
    <div v-else class="container flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4">
      <p class="text-label text-ink-soft">© {{ year }} fitroute</p>
      <ul class="flex flex-wrap gap-4 text-label text-ink-soft">
        <li v-for="link in LINKS" :key="link">{{ link }}</li>
      </ul>
    </div>
  </footer>
</template>
