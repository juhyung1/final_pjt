<script setup lang="ts">
import WelcomeClosing from '@/features/welcome/components/WelcomeClosing.vue'
import WelcomeFlow from '@/features/welcome/components/WelcomeFlow.vue'
import WelcomeHeader from '@/features/welcome/components/WelcomeHeader.vue'
import WelcomeHero from '@/features/welcome/components/WelcomeHero.vue'
import WelcomePreview from '@/features/welcome/components/WelcomePreview.vue'
import WelcomeTools from '@/features/welcome/components/WelcomeTools.vue'

// 새 랜딩(비회원 첫 화면). 기존 LandingView 와 코드를 공유하지 않는다. 공통 상단바·하단 없이 자기 헤더를 쓴다(meta.layout = 'landing').
// 순서: 첫 화면(시간 기반으로 자동 재생, 핵심 문구·부제·버튼) → 1·2·3 서비스 미리보기 카드 → 서비스 흐름(선언문 + 7단계) → 도구 → FITROUTE 입자 마무리 + CTA.
// 스크롤로 고정(sticky)하거나 스크롤 값으로 모양을 정하는 구간은 없다. 부드러운 스크롤(휠 가로채기)도 쓰지 않는다.
</script>

<template>
  <div class="welcome-root bg-[var(--w-bg)] text-[var(--w-fg)]">
    <WelcomeHeader />
    <!-- 고정 헤더 높이(h-16 / md:h-20)만큼 위를 비운다 -->
    <main id="main" class="pt-16 md:pt-20">
      <WelcomeHero />
      <WelcomePreview />
      <WelcomeFlow />
      <WelcomeTools />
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

<style>
/* 화면에 들어올 때 한 번 떠오르는 등장(.is-in 은 useInView 가 붙인다). 동작 줄이기에서는 처음부터 보인다. */
@media (prefers-reduced-motion: no-preference) {
  .welcome-root .w-rv {
    opacity: 0;
    transform: translateY(18px);
    transition:
      opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--w-rv-delay, 0s),
      transform 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--w-rv-delay, 0s);
  }
  .welcome-root .is-in .w-rv,
  .welcome-root .is-in.w-rv {
    opacity: 1;
    transform: none;
  }
}
</style>
