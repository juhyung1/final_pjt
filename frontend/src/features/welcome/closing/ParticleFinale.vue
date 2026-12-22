<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { prefersReducedMotion, subscribeFrame } from '../composables/useScrollEngine'
import { useInView } from '../composables/useInView'
import { useParticleWord } from '../composables/useParticleWord'
import { finaleDissolve } from './progress'

// 마지막 구간. 화면에 들어오면 흩어져 있던 입자가 시간으로 모여 "FITROUTE" 큰 글자가 되고, CTA 버튼은 처음부터 보인다.
// 스크롤로 고정하거나 되감지 않는다(예전 고정 구간 삭제). 동작 줄이기에서는 완성된 글자를 정지해서 보여 준다.
// 입자 글자(useParticleWord)는 1차 랜딩에서 가져왔고 단어는 브랜드명 FITROUTE(영문 대문자 로고타입) 그대로다.
const reduced = prefersReducedMotion()
const canvas = ref<HTMLCanvasElement | null>(null)
/** 글자가 놓일 자리. 캔버스는 이보다 훨씬 넓어서 입자가 화면 전체에서 모여든다 */
const slot = ref<HTMLElement | null>(null)
// 글자가 화면 가운데에 왔을 때 모이기 시작해야 모이는 장면이 보인다
const { inView } = useInView(slot, '0px', { threshold: 0.7 })
let dissolve = reduced ? 0 : 1
let stop: (() => void) | null = null

useParticleWord(canvas, slot, { text: 'FITROUTE', dissolve: () => dissolve })

watch(inView, (on) => {
  if (!on || reduced) return
  let since = 0
  stop = subscribeFrame(({ dt }) => {
    since += dt
    dissolve = finaleDissolve(since)
    if (dissolve <= 0) {
      stop?.()
      stop = null
    }
  })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <section
    class="relative flex min-h-[100svh] flex-col justify-center pt-24 pb-12 [@media(max-height:600px)]:pt-16"
  >
    <!-- 헤더 Start 내비 앵커 -->
    <span id="start" class="absolute top-0" aria-hidden="true"></span>
    <!-- 구간 위로 40svh 더 넓게 깔고 위쪽을 서서히 투명하게 해서, 모여드는 동안 네모난 경계가 보이지 않는다 -->
    <canvas
      ref="canvas"
      class="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(100%+40svh)] w-full [mask-image:linear-gradient(transparent,#000_28%)]"
      aria-hidden="true"
    ></canvas>
    <div class="container">
      <!-- 글자는 본문(1200px)보다 넓게, 로고 안쪽에서 1600px 까지 커진다 -->
      <div
        ref="slot"
        class="relative left-1/2 h-[40svh] min-h-[200px] w-full -translate-x-1/2 md:h-[52svh] min-[1200px]:w-[min(100rem,83.333vw-5rem)]"
      ></div>
    </div>

    <div class="relative flex justify-center pt-4 pb-10 md:pb-14">
      <BaseButton :to="{ name: 'Signup' }" size="lg" class="finale-cta"
        >내 경험으로 시작하기</BaseButton
      >
    </div>
  </section>
</template>

<style>
/* 마지막 버튼: 고리가 퍼지며 밝아졌다 돌아오기를 쉬지 않고 되풀이한다(헤더 시작하기는 3초에 한 번). 동작 줄이기에서는 멈춰 있다 */
@media (prefers-reduced-motion: no-preference) {
  .welcome-root .finale-cta {
    animation: finale-blink 1.4s ease-in-out infinite;
  }
}
@keyframes finale-blink {
  0% {
    box-shadow: 0 0 0 0 rgb(67 97 238 / 0.55);
    transform: scale(1);
  }
  50% {
    background-color: var(--ds-color-blue-500);
    transform: scale(1.05);
  }
  100% {
    box-shadow: 0 0 0 18px rgb(67 97 238 / 0);
    transform: scale(1);
  }
}
</style>
