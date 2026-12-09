<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import ChaptersSection from '@/features/welcome/components/WelcomeChapters.vue'
import WelcomeClosing from '@/features/welcome/components/WelcomeClosing.vue'
import WelcomeCylinder from '@/features/welcome/components/WelcomeCylinder.vue'
import WelcomeHeader from '@/features/welcome/components/WelcomeHeader.vue'
import WelcomeHero from '@/features/welcome/components/WelcomeHero.vue'
import WelcomeManifesto from '@/features/welcome/components/WelcomeManifesto.vue'
import { enableSmoothScroll } from '@/features/welcome/composables/useScrollEngine'

// 새 랜딩(비회원 첫 화면). 기존 LandingView 와 코드를 공유하지 않는다. 공통 상단바·하단 없이 자기 헤더를 쓴다(meta.layout = 'landing').
// 부드러운 스크롤은 이 화면에서만 켜고, 화면을 떠나면 끈다.
let disableSmooth: (() => void) | null = null
onMounted(() => {
  disableSmooth = enableSmoothScroll()
})
onBeforeUnmount(() => disableSmooth?.())
</script>

<template>
  <div class="welcome-root bg-[var(--w-bg)] text-[var(--w-fg)]">
    <WelcomeHeader />
    <main id="main">
      <WelcomeHero />
      <WelcomeManifesto />
      <ChaptersSection />
      <WelcomeCylinder />
      <WelcomeClosing />
    </main>
  </div>
</template>

<style scoped>
.welcome-root {
  --w-bg: #f4f7fc; /* 바탕(연한 종이색). 원본 로고(진한 글자)가 그대로 보이도록 밝은 바탕을 쓴다 */
  --w-fg: #0b1426; /* 글자·선 */
  --w-mute: #5b6a84;
  --w-accent: #4361ee;
  font-family: var(--ds-font-body);
}
</style>

<style>
/* 라벨 글꼴: 프로젝트 글꼴(NanumSquare Neo)만 쓴다. 영문 대문자 라벨은 자간을 벌려 갤러리 캡션 느낌을 낸다. */
.welcome-root .w-label {
  font-family: var(--ds-font-body);
  font-weight: 700;
}
</style>
