<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { ROLES } from '../welcomeContent'
import { prefersReducedMotion, subscribeFrame } from '../composables/useScrollEngine'
import { useInView } from '../composables/useInView'
import { useParticleWord } from '../composables/useParticleWord'
import { finaleDissolve } from './progress'

// 마지막 구간. 화면에 들어오면 흩어져 있던 입자가 시간으로 모여 "FITROUTE" 큰 글자가 되고, CTA 버튼은 처음부터 보인다.
// 스크롤로 고정하거나 되감지 않는다(예전 고정 구간 삭제). 동작 줄이기에서는 완성된 글자를 정지해서 보여 준다.
// 입자 글자(useParticleWord)는 1차 랜딩에서 가져왔고 단어는 브랜드명 FITROUTE(영문 대문자 로고타입) 그대로다.
const reduced = prefersReducedMotion()
const section = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const { inView } = useInView(section, '0px 0px -5% 0px')
let dissolve = reduced ? 0 : 1
let stop: (() => void) | null = null

useParticleWord(canvas, { text: 'FITROUTE', dissolve: () => dissolve })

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
  <section ref="section" class="relative flex flex-col">
    <!-- 헤더 Start 내비 앵커 -->
    <span id="start" class="scroll-mt-20" aria-hidden="true"></span>
    <canvas ref="canvas" class="h-[32vh] min-h-[200px] w-full md:h-[40vh]" aria-hidden="true"></canvas>

    <div class="flex justify-center px-5 pt-4 pb-10 md:pb-14">
      <BaseButton :to="{ name: 'Signup' }" size="lg">내 경험으로 시작하기</BaseButton>
    </div>

    <!-- 출처 띠: 상세 페이지의 출처 문구와 같은 톤 -->
    <p
      class="m-0 px-5 pb-5 text-center text-[12px] leading-relaxed text-[var(--w-mute)] md:text-[13px]"
    >
      한국산업인력공단 NCS · 커리어넷 데이터 기반 · 점수는 서버가 계산하고 AI는 설명만 해요
    </p>

    <footer
      class="flex justify-between border-t border-[rgb(11_20_38/0.2)] px-5 py-4 w-label text-[10px] tracking-[0.18em] text-[var(--w-mute)] uppercase md:px-10"
    >
      <span>© 2026 Fitroute</span>
      <span class="max-md:hidden">{{ ROLES.join(' · ') }}</span>
    </footer>
  </section>
</template>
