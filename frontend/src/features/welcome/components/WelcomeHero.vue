<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useParticleWord } from '../composables/useParticleWord'
import { pinnedProgress, scrollToElement, subscribeFrame } from '../composables/useScrollEngine'

// 첫 화면. 핏루트 글자가 입자로 모여 있다가 스크롤하면 흩어진다(파티클 분해).
// 섹션이 화면 2.2배 높이이고 안쪽이 sticky 라, 스크롤하는 동안 글자가 그 자리에서 부서진다.
const section = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const cue = ref<HTMLElement | null>(null)
let progress = 0
let stop: (() => void) | null = null

useParticleWord(canvas, { text: '핏루트', dissolve: () => Math.min(1, Math.max(0, (progress - 0.08) / 0.7)) })

onMounted(() => {
  stop = subscribeFrame(({ vh }) => {
    if (!section.value) return
    progress = pinnedProgress(section.value, vh)
    if (cue.value) cue.value.style.opacity = String(Math.max(0, 1 - progress * 6))
  })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <section ref="section" class="relative h-[220vh]" aria-labelledby="welcome-title">
    <div class="sticky top-0 h-screen overflow-hidden">
      <div class="welcome-grid pointer-events-none absolute inset-0" aria-hidden="true"></div>
      <h1 id="welcome-title" class="sr-only">핏루트. 추천이 아니라, 직접 해 본 경험으로 고르는 직무.</h1>
      <canvas ref="canvas" class="absolute inset-0 h-full w-full" aria-hidden="true"></canvas>

      <div class="pointer-events-none absolute inset-x-5 top-24 flex justify-between w-label text-[11px] tracking-[0.2em] text-[var(--w-mute)] uppercase md:inset-x-10 md:top-28">
        <span>(00) Job Experiment Lab</span>
        <span class="max-md:hidden">N 37°30′ — E 127°02′</span>
      </div>

      <div class="pointer-events-none absolute inset-x-5 bottom-10 flex items-end justify-between gap-6 md:inset-x-10 md:bottom-14">
        <p class="welcome-rise m-0 max-w-[16ch] font-heading text-2xl leading-tight text-[var(--w-fg)] md:max-w-[22ch] md:text-[2.5rem]">
          추천이 아니라,<br />해 본 경험으로 고릅니다.
        </p>
        <button
          ref="cue"
          type="button"
          class="pointer-events-auto flex items-center gap-3 border-0 bg-transparent p-0 w-label text-[11px] tracking-[0.3em] text-[var(--w-mute)] uppercase"
          @click="scrollToElement('manifesto')"
        >
          Scroll<span class="welcome-cue-line block h-10 w-px bg-[var(--w-mute)]"></span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.welcome-grid {
  background-image: linear-gradient(to right, rgb(11 20 38 / 0.05) 1px, transparent 1px);
  background-size: calc(100% / 12) 100%;
}
.welcome-rise {
  animation: welcome-rise 1.1s 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.welcome-cue-line {
  animation: welcome-cue 2.2s ease-in-out infinite;
  transform-origin: top;
}
@keyframes welcome-rise {
  from {
    clip-path: inset(0 0 100% 0);
    transform: translateY(24px);
  }
  to {
    clip-path: inset(0 0 -20% 0);
    transform: none;
  }
}
@keyframes welcome-cue {
  0%,
  100% {
    transform: scaleY(0.2);
  }
  50% {
    transform: scaleY(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .welcome-rise,
  .welcome-cue-line {
    animation: none;
  }
}
</style>
