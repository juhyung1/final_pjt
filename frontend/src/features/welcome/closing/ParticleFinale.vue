<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ROLES } from '../welcomeContent'
import { prefersReducedMotion, subscribeFrame } from '../composables/useScrollEngine'
import { useParticleWord } from '../composables/useParticleWord'
import { FINALE_LEAD, FINALE_VH, finaleCta, finaleDissolve, sectionProgress } from './progress'

// 마지막 화면. 한 화면이 고정된 채, 스크롤하면 흩어져 있던 입자가 모여 "FITROUTE" 큰 글자가 되고 그 아래에 CTA 가 나타난다.
// 1차 랜딩 첫 화면의 입자 글자(useParticleWord)를 그대로 가져왔고 단어는 브랜드명 FITROUTE 다(가로가 긴 단어라 폭에 맞춰 크기가 정해지고, 좁은 화면에서는 입자를 촘촘하게 뽑아 모양이 깨지지 않는다). 분해 정도와 CTA 는 스크롤 진행도 q 만으로 정해져서
// 스크롤을 올리면 글자가 다시 흩어지고 CTA 가 사라진다(가역). 동작 줄이기에서는 고정 없이 완성된 글자와 CTA 를 정지해서 보여 준다.
// 보조 링크("예시 먼저 살펴보기")는 비로그인으로 볼 수 있는 예시/데모 라우트가 없어 두지 않았다
// (/jobs 는 공개 화면이지만 사용자 기록 흐름의 예시가 아니라 실제 목록이다).
const reduced = prefersReducedMotion()
const section = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const cta = ref<HTMLElement | null>(null)
let dissolve = reduced ? 0 : 1
let stop: (() => void) | null = null

useParticleWord(canvas, { text: 'FITROUTE', dissolve: () => dissolve })

onMounted(() => {
  if (reduced) return
  function apply(vh: number) {
    if (!section.value) return
    const rect = section.value.getBoundingClientRect()
    const q = sectionProgress(rect.top, rect.height, vh, FINALE_LEAD)
    dissolve = finaleDissolve(q)
    const show = finaleCta(q)
    const el = cta.value
    if (el) {
      el.style.opacity = show.toFixed(3)
      el.style.transform = `translateY(${((1 - show) * 24).toFixed(2)}px)`
      // 보이지 않는 동안에는 눌리거나 탭으로 선택되지 않게 한다
      el.style.visibility = show < 0.02 ? 'hidden' : 'visible'
    }
  }
  apply(window.innerHeight)
  stop = subscribeFrame(({ vh }) => apply(vh))
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <section
    ref="section"
    class="relative"
    :style="reduced ? undefined : { height: `${FINALE_VH}vh` }"
  >
    <!-- 헤더 Start 내비 앵커: 고정 화면이 끝나는 위치(CTA 가 다 나온 상태)로 이동한다 -->
    <span
      id="start"
      class="absolute top-[calc(100%-100vh)] left-0 h-px w-px"
      aria-hidden="true"
    ></span>
    <div
      class="flex flex-col overflow-clip"
      :class="reduced ? 'min-h-[max(100svh,640px)]' : 'sticky top-0 h-screen'"
    >
      <canvas ref="canvas" class="mt-16 min-h-0 w-full flex-1 md:mt-20" aria-hidden="true"></canvas>

      <!-- 버튼은 글자 바로 아래. 움직이거나 깜박이지 않고 hover 때만 살짝 변한다 -->
      <div
        ref="cta"
        class="flex justify-center px-5 pb-10 md:pb-14"
        :style="reduced ? undefined : { visibility: 'hidden' }"
      >
        <RouterLink
          :to="{ name: 'Signup' }"
          class="inline-flex min-h-14 items-center justify-center rounded-[999px] bg-[var(--w-accent)] px-10 py-4 font-component text-[1.0625rem] font-bold text-white no-underline transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-[#3451d1] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--w-accent)]"
          >내 경험으로 시작하기</RouterLink
        >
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
    </div>
  </section>
</template>
