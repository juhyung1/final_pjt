<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import logo from '@/assets/brand/fitroute-logo.svg'
import { scrollToElement, subscribeFrame } from '../composables/useScrollEngine'

// 고정 헤더. 배경이 검정·뼈색으로 바뀌어도 글자가 보이도록 mix-blend-difference 를 쓴다.
const MENUS = [
  { id: 'flow', label: 'Flow' },
  { id: 'tools', label: 'Tools' },
  { id: 'start', label: 'Start' },
]

const bar = ref<HTMLElement | null>(null)
let stop: (() => void) | null = null

onMounted(() => {
  stop = subscribeFrame(({ y }) => {
    const max = document.documentElement.scrollHeight - window.innerHeight
    if (bar.value && max > 0) bar.value.style.transform = `scaleX(${Math.min(1, y / max)})`
  })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <RouterLink
    to="/welcome"
    class="fixed top-0 left-0 z-[60] flex h-16 items-center px-5 md:h-20 md:px-10"
    aria-label="핏루트 첫 화면"
    ><img :src="logo" alt="Fitroute" class="h-5 w-auto md:h-6"
  /></RouterLink>
  <header class="pointer-events-none fixed inset-x-0 top-0 z-50 text-white mix-blend-difference">
    <div class="flex h-16 items-center justify-between px-5 md:h-20 md:px-10">
      <span class="w-[126px] max-md:w-[100px]" aria-hidden="true"></span>
      <nav class="pointer-events-auto flex gap-8 max-md:hidden" aria-label="구역 이동">
        <a
          v-for="menu in MENUS"
          :key="menu.id"
          :href="`#${menu.id}`"
          class="w-label text-xs tracking-[0.2em] text-white uppercase no-underline opacity-70 transition-opacity hover:opacity-100"
          @click.prevent="scrollToElement(menu.id)"
        >
          {{ menu.label }}
        </a>
      </nav>
      <div class="pointer-events-auto flex items-center gap-6 w-label text-xs tracking-[0.16em]">
        <RouterLink :to="{ name: 'Login' }" class="text-white no-underline opacity-70 hover:opacity-100"
          >로그인</RouterLink
        >
        <RouterLink
          :to="{ name: 'Signup' }"
          class="border border-white px-4 py-2 text-white no-underline transition-colors hover:bg-white hover:text-black"
          >시작하기</RouterLink
        >
      </div>
    </div>
    <div ref="bar" class="h-px origin-left scale-x-0 bg-white" aria-hidden="true"></div>
  </header>
</template>
