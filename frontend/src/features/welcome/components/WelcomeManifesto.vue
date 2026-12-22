<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useInView } from '../composables/useInView'
import { prefersReducedMotion } from '../composables/useScrollEngine'
import QuadrantChart from './QuadrantChart.vue'

// 선언문. 검은 문장은 그대로 두고 강조색 단어만 아래에서 굴러 올라오며 바뀐다. 화면에 보이는 동안에만 돈다.
// 단어는 모두 두 글자이고 '으로'가 붙는 말로 골라, 바뀌어도 폭과 조사가 그대로다.
// 화면 읽기와 동작 줄이기에는 첫 단어로 된 고정 문장을 준다.
const WORDS = ['경험', '기록', '실험', '분석']
const ROLL_MS = 1800

const isStill = prefersReducedMotion()
const content = ref<HTMLElement | null>(null)
const { inView: isEntered } = useInView(content, '0px', { threshold: 0.35 })
const { inView: isVisible } = useInView(content, '0px', { threshold: 0.35, once: false })

const current = ref(0)
const previous = ref(-1)
let timer: number | undefined

function roll() {
  previous.value = current.value
  current.value = (current.value + 1) % WORDS.length
}
watch(isVisible, (visible) => {
  window.clearInterval(timer)
  if (visible && !isStill) timer = window.setInterval(roll, ROLL_MS)
})
onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <section
    id="manifesto"
    class="relative flex min-h-screen flex-col justify-center bg-[var(--w-bg)] py-24 text-[var(--w-fg)]"
    aria-labelledby="manifesto-title"
  >
    <div ref="content" class="container" :class="{ 'is-in': isEntered }">
      <p class="m-0 mb-8 w-label text-[11px] tracking-[0.2em] text-[var(--w-mute)] uppercase">
        (01) Manifesto
      </p>
      <h2 id="manifesto-title" class="sr-only">Fitroute가 일하는 방식</h2>
      <div class="grid items-center gap-10 md:grid-cols-12 md:gap-12">
        <div class="md:col-span-8">
          <p
            class="m-0 font-heading text-[clamp(1.9rem,9.5vw,3rem)] leading-[1.25] md:text-[clamp(2.5rem,5.6vw,5rem)] md:leading-[1.25]"
          >
            <span class="block">추천이 아니라,</span>
            <span class="block whitespace-nowrap">
              <span v-if="isStill" class="text-[var(--w-accent)]">{{ WORDS[0] }}</span>
              <template v-else>
                <span class="sr-only">{{ WORDS[0] }}</span>
                <span class="roll-mask text-[var(--w-accent)]" aria-hidden="true">
                  <span
                    v-for="(word, i) in WORDS"
                    :key="word"
                    class="roll-word"
                    :class="{ 'is-current': i === current, 'is-leaving': i === previous }"
                    >{{ word }}</span
                  >
                </span> </template
              >으로 고릅니다.
            </span>
          </p>
          <p class="m-0 mt-6 text-md leading-relaxed text-[var(--w-mute)] md:text-lg">
            작게 해 보고, 달라진 판단을 눈으로 확인합니다.
          </p>
        </div>
        <div class="roll-chart md:col-span-4">
          <div class="mx-auto w-full max-w-[min(100%,50vh)]">
            <QuadrantChart :ready="isEntered" />
          </div>
          <p class="m-0 mt-4 w-label text-[11px] tracking-[0.12em] text-[var(--w-mute)]">
            예시 그림이며 실제 분석 결과가 아닙니다.
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 단어가 굴러가는 칸. 단어를 한 칸에 겹쳐 두어 단어가 바뀌어도 뒤에 오는 글자가 움직이지 않는다 */
.roll-mask {
  display: inline-grid;
  overflow: hidden;
  vertical-align: top;
}
.roll-word {
  grid-area: 1 / 1;
}

@media (prefers-reduced-motion: no-preference) {
  /* 기다리는 단어는 아래에 숨어 있다. 위로 빠진 단어는 전환 없이 아래로 돌아온다 */
  .roll-word {
    transform: translateY(100%);
  }
  .roll-word.is-current {
    transform: none;
  }
  .roll-word.is-leaving {
    transform: translateY(-100%);
  }
  .roll-word.is-current,
  .roll-word.is-leaving {
    transition: transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .roll-chart {
    opacity: 0;
    transform: translateY(24px);
    transition:
      opacity 0.8s ease-out 0.3s,
      transform 0.8s ease-out 0.3s;
  }
  .is-in .roll-chart {
    opacity: 1;
    transform: none;
  }
}
</style>
