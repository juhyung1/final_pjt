<script setup lang="ts">
import { ref } from 'vue'
import WelcomeClosing from '@/features/welcome/components/WelcomeClosing.vue'
import WelcomeFlow from '@/features/welcome/components/WelcomeFlow.vue'
import WelcomeHeader from '@/features/welcome/components/WelcomeHeader.vue'
import WelcomeHero from '@/features/welcome/components/WelcomeHero.vue'
import WelcomeHook from '@/features/welcome/components/WelcomeHook.vue'
import WelcomePreview from '@/features/welcome/components/WelcomePreview.vue'
import WelcomeTools from '@/features/welcome/components/WelcomeTools.vue'

// 새 랜딩(비회원 첫 화면). 기존 LandingView 와 코드를 공유하지 않는다. 공통 상단바·하단 없이 자기 헤더를 쓴다(meta.layout = 'landing').
// 순서: 첫 장면(큰 글씨 두 문장, 자동 재생) → 핵심 문구와 가지 그림·버튼 → 1·2·3 서비스 미리보기 카드 → 서비스 흐름(선언문 + 7단계) → 도구 → FITROUTE 입자 마무리 + CTA.
// 스크롤로 고정(sticky)하거나 스크롤 값으로 모양을 정하는 구간은 없다. 부드러운 스크롤(휠 가로채기)도 쓰지 않는다.

// 왼쪽 위 로고를 누르면 맨 위로 올라가 첫 애니메이션을 처음부터 다시 보여 준다.
// 첫 장면(WelcomeHook)과 다음 화면(WelcomeHero)의 key 를 바꿔 다시 만들면 진입 모션과 캔버스 장면이 처음 상태로 돌아간다.
// 천천히 올라가면 지나는 화면이 먼저 재생돼 버리므로 바로 맨 위로 옮긴다.
const introKey = ref(0)
function restartIntro() {
  window.scrollTo({ top: 0, behavior: 'instant' })
  introKey.value += 1
}
</script>

<template>
  <div class="welcome-root bg-[var(--w-bg)] text-[var(--w-fg)]">
    <WelcomeHeader @logo="restartIntro" />
    <!-- 고정 헤더 높이(h-16 / md:h-20)만큼 위를 비운다 -->
    <!-- 로그인 후 화면과 같은 본문 너비·좌우 여백(.container). 바탕색은 root 가 깔아 화면 끝까지 이어진다. -->
    <main id="main" class="container pt-16 md:pt-20">
      <WelcomeHook :key="`hook-${introKey}`" />
      <WelcomeHero :key="`hero-${introKey}`" />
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
