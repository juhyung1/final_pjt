<script setup lang="ts">
import logo from '@/assets/brand/fitroute-logo.svg'

// 로그인·회원가입 전용 틀(meta.layout 'auth'). 첫 화면(/welcome)과 같은 연한 종이색 바탕과 글꼴을 쓰고,
// 상단 메뉴·하단 없이 로고(첫 화면으로)와 가운데 카드만 둔다.
</script>

<template>
  <div class="flex min-h-screen flex-col bg-[#f4f7fc] text-[#0b1426]">
    <a
      href="#main"
      class="absolute -top-25 left-2 z-toast rounded-md bg-surface px-3 py-2 text-sm font-semibold text-primary-600 shadow-md focus:top-2"
    >
      본문으로 건너뛰기
    </a>
    <!-- 로고 자리는 첫 화면·상단바와 같다: 본문 너비(container)의 왼쪽, 같은 높이와 크기 -->
    <header class="container flex h-(--header-height) items-center">
      <RouterLink to="/welcome" aria-label="핏루트 첫 화면">
        <img :src="logo" alt="Fitroute" class="h-5 w-auto md:h-6" />
      </RouterLink>
    </header>
    <main
      id="main"
      tabindex="-1"
      class="flex flex-1 flex-col items-center justify-center px-4 pt-2 pb-16 focus:outline-none sm:px-6"
    >
      <slot />
    </main>
  </div>
</template>
