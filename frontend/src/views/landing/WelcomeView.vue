<script setup lang="ts">
import { ref } from 'vue'
import HookLines from '@/features/welcome/closing/HookLines.vue'
import WelcomeChapters from '@/features/welcome/components/WelcomeChapters.vue'
import WelcomeClosing from '@/features/welcome/components/WelcomeClosing.vue'
import WelcomeCylinder from '@/features/welcome/components/WelcomeCylinder.vue'
import WelcomeHeader from '@/features/welcome/components/WelcomeHeader.vue'
import WelcomeManifesto from '@/features/welcome/components/WelcomeManifesto.vue'
import WelcomePreview from '@/features/welcome/components/WelcomePreview.vue'

// 새 랜딩(비회원 첫 화면). 기존 LandingView 와 코드를 공유하지 않는다. 공통 상단바·하단 없이 자기 헤더를 쓴다(meta.layout = 'landing').
// 순서: 후크 문장(한 화면, 시간 재생) + 1·2·3 서비스 미리보기 카드 → 선언문 → 7단계 챕터 → 도구 실린더 → FITROUTE 입자 마무리 + CTA.
// 선언문·챕터·실린더는 화면 끝까지 바탕을 깔고 안쪽에서 .container 로 맞춘다. 챕터와 실린더는 sticky 구간이라 각자 자기 높이로 진행도를 잰다.

// 왼쪽 위 로고를 누르면 맨 위로 올라가 첫 애니메이션을 처음부터 다시 보여 준다.
// 맨 위 구간의 key 를 바꿔 다시 만들면 후크 애니메이션이 처음부터 재생되고 카드 등장 단계도 처음으로 돌아간다. 긴 sticky 구간을 훑고 지나가지 않게 바로 이동한다.
const introKey = ref(0)
function restartIntro() {
  window.scrollTo({ top: 0, behavior: 'instant' })
  introKey.value += 1
}
</script>

<template>
  <div class="welcome-root bg-[var(--w-bg)] text-[var(--w-fg)]">
    <WelcomeHeader @logo="restartIntro" />
    <main id="main">
      <!-- 고정 헤더 높이(h-16 / md:h-20)만큼 위를 비운다 -->
      <div :key="introKey" class="container pt-16 md:pt-20">
        <HookLines />
        <WelcomePreview />
      </div>
      <WelcomeManifesto />
      <WelcomeChapters />
      <WelcomeCylinder />
      <div class="container">
        <WelcomeClosing />
      </div>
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
