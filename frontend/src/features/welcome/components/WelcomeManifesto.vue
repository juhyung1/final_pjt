<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import QuadrantChart from './QuadrantChart.vue'
import { passProgress, prefersReducedMotion, subscribeFrame } from '../composables/useScrollEngine'

// 클립패스 리빌. 문장은 줄마다 아래에서 열리고, 오른쪽 4분면 판은 가운데에서 사각형으로 열린다.
// 판이 열리는 정도는 스크롤 진행도(--p)로 정해 스크롤을 되돌리면 다시 닫힌다.
const LINES = [
  '직무 추천은 이유를 말해 주지 않습니다.',
  '그래서 먼저 해 보기로 했습니다.',
  '기록하고, 작게 실험하고,',
  '달라진 판단을 눈으로 확인합니다.',
]

const section = ref<HTMLElement | null>(null)
const plate = ref<HTMLElement | null>(null)
const lines = ref<HTMLElement[]>([])
const ready = ref(false)
let stop: (() => void) | null = null

onMounted(() => {
  // 동작 줄이기: 스크롤에 맞춰 열지 않고 문장과 4분면을 처음부터 다 보여 준다.
  if (prefersReducedMotion()) {
    ready.value = true
    if (plate.value) plate.value.style.clipPath = 'none'
    return
  }
  stop = subscribeFrame(({ vh }) => {
    if (!section.value) return
    const p = passProgress(section.value, vh)
    // 0.18~0.5 구간에서 판이 열린다.
    const open = Math.min(1, Math.max(0, (p - 0.18) / 0.32))
    const eased = 1 - Math.pow(1 - open, 3)
    // 판이 거의 열렸을 때 점이 제자리로 들어간다. 값이 바뀔 때만 ref 를 건드린다.
    const nowReady = open > 0.85
    if (nowReady !== ready.value) ready.value = nowReady
    if (plate.value) {
      const inset = (1 - eased) * 48
      plate.value.style.clipPath = `inset(${inset}% ${inset}% ${inset}% ${inset}%)`
    }
    lines.value.forEach((line, index) => {
      const local = Math.min(1, Math.max(0, (p - 0.14 - index * 0.045) / 0.12))
      line.style.clipPath = `inset(0 0 ${(1 - local) * 100}% 0)`
      line.style.transform = `translateY(${(1 - local) * 40}%)`
    })
  })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <section
    id="manifesto"
    ref="section"
    class="relative bg-[var(--w-bg)] flex min-h-screen flex-col justify-center py-24 text-[var(--w-fg)]"
    aria-labelledby="manifesto-title"
  >
    <div class="container">
      <p class="m-0 mb-8 w-label text-[11px] tracking-[0.2em] text-[var(--w-mute)] uppercase">
        (01) Manifesto
      </p>
      <h2 id="manifesto-title" class="sr-only">Fitroute가 일하는 방식</h2>
      <div class="grid items-center gap-10 md:grid-cols-12 md:gap-12">
        <div class="md:col-span-8">
          <p
            v-for="(text, index) in LINES"
            :key="text"
            class="m-0 overflow-hidden font-heading text-[clamp(1.6rem,6.4vw,2.2rem)] leading-[1.3] md:text-[clamp(1.6rem,2.8vw,2.75rem)] md:leading-[1.3]"
          >
            <span
              :ref="
                (el) => {
                  if (el) lines[index] = el as HTMLElement
                }
              "
              class="block will-change-transform"
              :class="index > 1 ? 'text-[var(--w-accent)]' : ''"
              >{{ text }}</span
            >
          </p>
        </div>
        <div class="md:col-span-4">
          <div
            ref="plate"
            class="mx-auto w-full max-w-[min(100%,50vh)]"
            style="clip-path: inset(48%)"
          >
            <QuadrantChart :ready="ready" />
          </div>
          <p class="m-0 mt-4 w-label text-[11px] tracking-[0.12em] text-[var(--w-mute)]">
            예시 그림이며 실제 분석 결과가 아닙니다.
          </p>
        </div>
      </div>
    </div>
  </section>
</template>
