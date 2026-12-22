<script setup lang="ts">
import { ref } from 'vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import AppScrollHint from '@/components/layout/AppScrollHint.vue'
import HookLines from '@/features/welcome/closing/HookLines.vue'
import WelcomeChapters from '@/features/welcome/components/WelcomeChapters.vue'
import WelcomeClosing from '@/features/welcome/components/WelcomeClosing.vue'
import WelcomeCylinder from '@/features/welcome/components/WelcomeCylinder.vue'
import WelcomeHeader from '@/features/welcome/components/WelcomeHeader.vue'
import { CHAPTERS } from '@/features/welcome/welcomeContent'
import { scrollToElement, smoothScrollTo } from '@/features/welcome/composables/smoothScroll'

// 새 랜딩(비회원 첫 화면). 기존 LandingView 와 코드를 공유하지 않는다. 상단은 자기 헤더(meta.layout = 'landing'), 하단은 다른 화면과 같은 AppFooter 를 쓴다.
// 순서: 후크 문장(한 화면, 시간 재생) → 일곱 기능 탭 → 도구 실린더 → FITROUTE 입자 마무리 + CTA.
// 기능 탭·실린더·마무리는 화면 끝까지 바탕을 깔고 안쪽에서 .container 로 맞춘다. 스크롤을 붙잡는 구간은 없고, 등장 동작은 화면에 들어올 때 시간으로 재생한다.

// 왼쪽 위 로고를 누르면 맨 위로 올라가 첫 애니메이션을 처음부터 다시 보여 준다.
// 맨 위 구간의 key 를 바꿔 다시 만들면 후크 애니메이션이 처음부터 재생된다. 올라가는 도중에 직접 스크롤하면 그 자리에 두고 다시 재생하지 않는다.
const introKey = ref(0)
// 스크롤 화살표가 차례로 들르는 구간. flow-* 는 좁은 화면에서 세로로 쌓은 기능이고, 넓은 화면에는 없어서 건너뛴다.
const STOPS = ['flow', ...CHAPTERS.slice(1).map(({ key }) => `flow-${key}`), 'tools', 'start']
async function restartIntro() {
  if (await smoothScrollTo(0)) introKey.value += 1
}
</script>

<template>
  <div class="welcome-root bg-[var(--w-bg)] text-[var(--w-fg)]">
    <WelcomeHeader @logo="restartIntro" />
    <main id="main">
      <!-- 고정 헤더 높이(h-14 / md:h-18)만큼 위를 비운다 -->
      <div :key="introKey" class="container pt-14 md:pt-18">
        <HookLines />
      </div>
      <WelcomeChapters />
      <WelcomeCylinder />
      <WelcomeClosing />
    </main>
    <AppFooter />
    <!-- 마지막 구간에 닿을 때까지 아래에 더 있음을 알리고, 누르면 다음 구간으로 내려간다. 하단 탭이 없는 화면이라 모바일에서도 바닥에 붙인다 -->
    <AppScrollHint class="max-md:bottom-4!" :stops="STOPS" @go="scrollToElement" />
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
/* 상단바: 1440 보다 넓은 화면에서도 좌우 여백 비율(8.33%)을 지킨다. 공통 .container 는 1200px 에서 멈춘다 */
@media (min-width: 1440px) {
  .welcome-root .container {
    max-width: none;
    padding-inline: 8.3334vw;
  }
}
/* 본문: 로고보다 40px 안쪽에서 시작하고, 화면이 아무리 넓어도 1200px 을 넘지 않게 가운데에 둔다 */
@media (min-width: 1024px) {
  .welcome-root main .container {
    max-width: none;
    padding-inline: 4rem;
  }
}
@media (min-width: 1200px) {
  .welcome-root main .container {
    padding-inline: max(8.3334vw + 2.5rem, (100% - 75rem) / 2);
  }
}
/* 라벨 글꼴: 프로젝트 글꼴(NanumSquare Neo)만 쓴다. 영문 대문자 라벨은 자간을 벌려 갤러리 캡션 느낌을 낸다. */
.welcome-root .w-label {
  font-family: var(--ds-font-body);
  font-weight: 700;
}
</style>
