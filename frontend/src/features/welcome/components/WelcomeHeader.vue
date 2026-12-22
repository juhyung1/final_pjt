<script setup lang="ts">
import logo from '@/assets/brand/fitroute-logo.svg'
import BaseButton from '@/components/common/BaseButton.vue'
import { scrollToElement } from '../composables/smoothScroll'

// 고정 헤더. 높이·로고·버튼은 로그인 뒤 상단바(AppHeader)와 같은 크기다. 바탕은 bg-bg/90 + blur 로 깔아 어느 폭에서도 아래 글자와 겹쳐 읽기 어렵지 않게 한다.
// (예전에는 글자색을 뒤집는 혼합 모드를 썼지만 모든 구간이 밝은 바탕이 되어 필요 없고, 모바일에서 히어로 제목과 겹쳐 읽기 어려웠다.)
// 스크롤 진행 막대(매 프레임 scrollHeight 를 읽던 코드)는 페이지가 짧아져 없앴다.
const emit = defineEmits<{ (e: 'logo'): void }>()
const MENUS = [
  { id: 'flow', label: 'Flow' },
  { id: 'tools', label: 'Tools' },
  { id: 'start', label: 'Start' },
]
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 top-0 z-[60] h-(--header-height)">
    <div class="container flex h-full items-center">
      <RouterLink
        to="/welcome"
        class="pointer-events-auto flex items-center"
        aria-label="핏루트 첫 화면 (처음부터 다시 보기)"
        @click.prevent="emit('logo')"
        ><img :src="logo" alt="Fitroute" class="h-5 w-auto md:h-6"
      /></RouterLink>
    </div>
  </div>
  <header
    class="fixed inset-x-0 top-0 z-50 border-b border-line/60 bg-bg/90 text-text backdrop-blur"
  >
    <div class="container flex h-(--header-height) items-center justify-between">
      <span class="w-[126px]" aria-hidden="true"></span>
      <nav class="flex gap-8 max-md:hidden" aria-label="구역 이동">
        <a
          v-for="menu in MENUS"
          :key="menu.id"
          :href="`#${menu.id}`"
          class="w-label text-xs tracking-[0.2em] text-text uppercase no-underline opacity-70 transition-opacity hover:opacity-100"
          @click.prevent="scrollToElement(menu.id)"
        >
          {{ menu.label }}
        </a>
      </nav>
      <div class="flex items-center gap-3 md:gap-4">
        <BaseButton :to="{ name: 'Login' }" variant="ghost">로그인</BaseButton>
        <BaseButton :to="{ name: 'Signup' }" class="start-cta">시작하기</BaseButton>
      </div>
    </div>
  </header>
</template>

<style>
/* 시작하기: 올리거나 포커스하면 살짝 커지고(1.04), 평소에는 3초마다 한 번 은은한 링이 퍼진다. 동작 줄이기에서는 둘 다 없다. */
.welcome-root .start-cta {
  font-weight: 700;
}
@media (prefers-reduced-motion: no-preference) {
  .welcome-root .start-cta {
    transition:
      transform 0.25s cubic-bezier(0.16, 1, 0.3, 1),
      background-color 0.2s;
    animation: start-pulse 3.2s ease-in-out 1.5s infinite;
  }
  .welcome-root .start-cta:hover,
  .welcome-root .start-cta:focus-visible {
    transform: scale(1.04);
    animation: none;
  }
}
@keyframes start-pulse {
  0%,
  70%,
  100% {
    box-shadow: 0 0 0 0 rgb(67 97 238 / 0);
    transform: scale(1);
  }
  80% {
    box-shadow: 0 0 0 6px rgb(67 97 238 / 0.22);
    transform: scale(1.03);
  }
}
</style>
