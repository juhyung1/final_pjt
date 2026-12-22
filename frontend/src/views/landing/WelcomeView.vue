<script setup lang="ts">
import { ref } from 'vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import HookLines from '@/features/welcome/closing/HookLines.vue'
import WelcomeChapters from '@/features/welcome/components/WelcomeChapters.vue'
import WelcomeClosing from '@/features/welcome/components/WelcomeClosing.vue'
import WelcomeCylinder from '@/features/welcome/components/WelcomeCylinder.vue'
import WelcomeHeader from '@/features/welcome/components/WelcomeHeader.vue'
import { smoothScrollTo } from '@/features/welcome/composables/smoothScroll'

// 새 랜딩(비회원 첫 화면). 기존 LandingView 와 코드를 공유하지 않는다. 상단은 자기 헤더(meta.layout = 'landing'), 하단은 다른 화면과 같은 AppFooter 를 쓴다.
// 순서: 후크 문장(한 화면, 시간 재생) → 일곱 기능 탭 → 도구 실린더 → FITROUTE 입자 마무리 + CTA.
// 기능 탭·실린더·마무리는 화면 끝까지 바탕을 깔고 안쪽에서 .container 로 맞춘다. 스크롤을 붙잡는 구간은 없고, 등장 동작은 화면에 들어올 때 시간으로 재생한다.

// 왼쪽 위 로고를 누르면 맨 위로 올라가 첫 애니메이션을 처음부터 다시 보여 준다.
// 맨 위 구간의 key 를 바꿔 다시 만들면 후크 애니메이션이 처음부터 재생된다. 올라가는 도중에 직접 스크롤하면 그 자리에 두고 다시 재생하지 않는다.
const introKey = ref(0)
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
/* 화면 크기에 맞춘 확대. --w-u 는 시안 1px 이고 1440×760 에서 1px, 2560 모니터에서 약 1.7px 이다.
   가로만 넓고 낮은 창에서 넘치지 않게 높이도 함께 본다. 간격·글자 토큰을 본문 안에서만 바꿔 상단바·푸터 크기는 그대로 둔다 */
.welcome-root main {
  --w-u: clamp(0.0625rem, min(100vw / 1440, 100svh / 760), 0.12rem);
  --ds-spacing: calc(var(--w-u) * 4);
  --ds-font-size-sm: calc(var(--w-u) * 14);
  --ds-font-size-md: calc(var(--w-u) * 15);
  --ds-font-size-lg: calc(var(--w-u) * 17);
  --ds-font-size-xl: calc(var(--w-u) * 22);
}
</style>

<style>
/* 1440 보다 넓은 화면에서도 좌우 여백 비율(8.33%)을 지킨다. 공통 .container 는 1200px 에서 멈춘다 */
@media (min-width: 1440px) {
  .welcome-root .container {
    max-width: none;
    padding-inline: 8.3334vw;
  }
}
/* 라벨 글꼴: 프로젝트 글꼴(NanumSquare Neo)만 쓴다. 영문 대문자 라벨은 자간을 벌려 갤러리 캡션 느낌을 낸다. */
.welcome-root .w-label {
  font-family: var(--ds-font-body);
  font-weight: 700;
}
</style>
