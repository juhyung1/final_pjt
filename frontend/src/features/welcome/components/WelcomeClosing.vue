<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ROLES } from '../welcomeContent'
import { useParticleWord } from '../composables/useParticleWord'
import { subscribeFrame } from '../composables/useScrollEngine'

// 마지막 화면. 첫 화면과 반대로, 화면에 들어올수록 흩어져 있던 입자가 모여 "시작"이 된다.
const section = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const cta = ref<HTMLElement | null>(null)
let dissolve = 1
let stop: (() => void) | null = null

useParticleWord(canvas, { text: '시작', dissolve: () => dissolve })

onMounted(() => {
  stop = subscribeFrame(({ vh }) => {
    if (!section.value) return
    const rect = section.value.getBoundingClientRect()
    const enter = Math.min(1, Math.max(0, (vh - rect.top) / vh))
    dissolve = 1 - Math.pow(enter, 1.4)
    if (cta.value) {
      const show = Math.min(1, Math.max(0, (enter - 0.82) / 0.18))
      cta.value.style.opacity = String(show)
      cta.value.style.transform = `translateY(${(1 - show) * 24}px)`
    }
  })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <section id="start" ref="section" class="relative h-[180vh] bg-[var(--w-bg)] text-[var(--w-fg)]" aria-labelledby="start-title">
    <div class="sticky top-0 flex h-screen flex-col overflow-hidden">
      <p class="m-0 px-5 pt-24 w-label text-[11px] tracking-[0.2em] text-[var(--w-mute)] uppercase md:px-10 md:pt-28">(03) Start</p>
      <h2 id="start-title" class="sr-only">직접 해 보면 알게 됩니다. 첫 경험 하나부터 시작하세요.</h2>
      <canvas ref="canvas" class="min-h-0 w-full flex-1" aria-hidden="true"></canvas>
      <div ref="cta" class="flex flex-col gap-8 px-5 pb-10 will-change-transform md:flex-row md:items-end md:justify-between md:px-10">
        <p class="m-0 max-w-[20ch] font-heading text-2xl leading-snug md:text-[2.5rem]">첫 경험 하나만 적어 보세요.</p>
        <div class="flex flex-wrap gap-4 w-label text-xs tracking-[0.16em]">
          <RouterLink
            :to="{ name: 'Signup' }"
            class="bg-[var(--w-accent)] px-8 py-4 text-white no-underline transition-transform hover:-translate-y-1"
            >직무 탐색 시작 →</RouterLink
          >
          <RouterLink
            :to="{ name: 'Login' }"
            class="border border-[rgb(11_20_38/0.5)] px-8 py-4 text-[var(--w-fg)] no-underline transition-colors hover:bg-[var(--w-fg)] hover:text-white"
            >로그인</RouterLink
          >
        </div>
      </div>
      <footer class="flex justify-between border-t border-[rgb(11_20_38/0.2)] px-5 py-4 w-label text-[10px] tracking-[0.18em] text-[var(--w-mute)] uppercase md:px-10">
        <span>© 2026 Fitroute</span>
        <span class="max-md:hidden">{{ ROLES.join(' · ') }}</span>
      </footer>
    </div>
  </section>
</template>
