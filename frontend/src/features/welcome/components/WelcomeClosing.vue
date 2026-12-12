<script setup lang="ts">
import ParticleFinale from '../closing/ParticleFinale.vue'

// 마지막 구간: 입자가 모여 "FITROUTE" 가 되고 그 아래에 CTA 가 나온다(화면에 들어오면 시간으로 재생).
// 첫 화면 문구는 WelcomeHero.vue, 서비스 미리보기 카드는 그 아래(WelcomePreview.vue)에 있다.
// 보조 링크("예시 먼저 살펴보기")는 비로그인으로 볼 수 있는 예시/데모 라우트가 없어 두지 않았다
// (/jobs 는 공개 화면이지만 사용자 기록 흐름의 예시가 아니라 실제 목록이다).
</script>

<template>
  <section
    class="wc-root relative bg-[var(--w-bg)] text-[var(--w-fg)]"
    aria-labelledby="start-title"
  >
    <h2 id="start-title" class="sr-only">핏루트. 내 경험으로 직무 방향을 찾아보세요.</h2>
    <ParticleFinale />
  </section>
</template>
