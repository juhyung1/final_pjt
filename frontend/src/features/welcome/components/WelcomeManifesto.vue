<script setup lang="ts">
import { ref } from 'vue'
import { useInView } from '../composables/useInView'
import QuadrantChart from './QuadrantChart.vue'

// 선언문. 구간이 화면에 들어오면 한 번, 단어가 가림막 아래에서 차례로 말려 올라온다(시간 재생, 스크롤 위치와 무관).
// 화면 읽기에는 온전한 문장을 주고, 쪼갠 단어는 숨긴다. 동작 줄이기에서는 처음부터 다 보인다.
const LINES = [
  '직무 추천은 이유를 말해 주지 않습니다.',
  '그래서 먼저 해 보기로 했습니다.',
  '기록하고, 작게 실험하고,',
  '달라진 판단을 눈으로 확인합니다.',
]
// 단어 순번은 문장을 넘어 이어진다(윗줄이 끝난 뒤 아랫줄이 시작한다).
let order = 0
const ROWS = LINES.map((text) => ({
  text,
  words: text.split(' ').map((word) => ({ word, order: order++ })),
}))

const content = ref<HTMLElement | null>(null)
const { inView } = useInView(content, '0px', { threshold: 0.35 })
</script>

<template>
  <section
    id="manifesto"
    class="relative flex min-h-screen flex-col justify-center bg-[var(--w-bg)] py-24 text-[var(--w-fg)]"
    aria-labelledby="manifesto-title"
  >
    <div ref="content" class="container" :class="{ 'is-in': inView }">
      <p class="m-0 mb-8 w-label text-[11px] tracking-[0.2em] text-[var(--w-mute)] uppercase">
        (01) Manifesto
      </p>
      <h2 id="manifesto-title" class="sr-only">Fitroute가 일하는 방식</h2>
      <div class="grid items-center gap-10 md:grid-cols-12 md:gap-12">
        <div class="md:col-span-8">
          <p
            v-for="(row, index) in ROWS"
            :key="row.text"
            class="m-0 font-heading text-[clamp(1.6rem,6.4vw,2.2rem)] leading-[1.3] md:text-[clamp(1.6rem,2.8vw,2.75rem)] md:leading-[1.3]"
            :class="index > 1 ? 'text-[var(--w-accent)]' : ''"
          >
            <span class="sr-only">{{ row.text }}</span>
            <span aria-hidden="true">
              <template v-for="item in row.words" :key="item.order">
                <span class="roll-mask"
                  ><span class="roll-word" :style="{ '--i': item.order }">{{
                    item.word
                  }}</span></span
                >{{ ' ' }}
              </template>
            </span>
          </p>
        </div>
        <div class="roll-chart md:col-span-4">
          <div class="mx-auto w-full max-w-[min(100%,50vh)]">
            <QuadrantChart :ready="inView" />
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
/* 단어 가림막. 위아래 여백(같은 크기의 음수 margin 으로 상쇄)은 받침·글자 꼬리가 잘리지 않게 한다 */
.roll-mask {
  display: inline-block;
  overflow: hidden;
  padding-block: 0.12em;
  margin-block: -0.12em;
  vertical-align: top;
}
.roll-word {
  display: inline-block;
}

@media (prefers-reduced-motion: no-preference) {
  .roll-word {
    transform: translateY(115%);
    transition: transform 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) calc(var(--i) * 90ms);
  }
  .roll-chart {
    opacity: 0;
    transform: translateY(24px);
    transition:
      opacity 0.8s ease-out 0.3s,
      transform 0.8s ease-out 0.3s;
  }
  .is-in .roll-word,
  .is-in .roll-chart {
    opacity: 1;
    transform: none;
  }
}
</style>
