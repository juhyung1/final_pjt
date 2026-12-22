<script setup lang="ts">
import { ref } from 'vue'
import QuadrantChart from './QuadrantChart.vue'
import { CHAPTERS } from '../welcomeContent'
import { useInView } from '../composables/useInView'

// 서비스 흐름 한 구간. 예전의 선언문(클립패스) + 일곱 장 와이프 챕터를 합쳤다.
// 선언문 네 줄과 4분면 예시, 그 아래 7단계가 한 줄 요약 카드로 놓인다. 등장은 화면에 들어올 때 CSS 로 한 번만 재생한다.
const LINES = [
  '직무 추천은 이유를 말해 주지 않습니다.',
  '그래서 먼저 해 보기로 했습니다.',
  '기록하고, 작게 실험하고,',
  '달라진 판단을 눈으로 확인합니다.',
]

const root = ref<HTMLElement | null>(null)
const { inView } = useInView(root)
</script>

<template>
  <section
    id="flow"
    ref="root"
    class="relative scroll-mt-16 bg-[var(--w-bg)] py-14 text-[var(--w-fg)] md:scroll-mt-20 md:py-20"
    :class="{ 'is-in': inView }"
    aria-labelledby="flow-title"
  >
    <h2 id="flow-title" class="sr-only">핏루트가 일하는 방식과 일곱 단계</h2>
    <div class="grid items-center gap-8 md:grid-cols-12 md:gap-12">
      <div class="md:col-span-8">
        <p
          v-for="(text, index) in LINES"
          :key="text"
          class="w-rv m-0 font-heading text-[clamp(1.4rem,5.6vw,2rem)] leading-[1.35] md:text-[clamp(1.7rem,2.8vw,3rem)]"
          :class="index > 1 ? 'text-[var(--w-accent)]' : ''"
          :style="{ '--w-rv-delay': `${index * 0.12}s` }"
        >
          {{ text }}
        </p>
      </div>
      <div class="w-rv md:col-span-4" style="--w-rv-delay: 0.3s">
        <div class="mx-auto w-full max-w-[min(100%,360px)]">
          <QuadrantChart :ready="inView" />
        </div>
        <p class="m-0 mt-3 w-label text-[11px] tracking-[0.12em] text-[var(--w-mute)]">
          예시 그림이며 실제 분석 결과가 아닙니다.
        </p>
      </div>
    </div>

    <ol
      class="m-0 mt-10 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4 lg:grid-cols-7 md:mt-14"
      aria-label="핏루트의 일곱 단계"
    >
      <li
        v-for="(chapter, i) in CHAPTERS"
        :key="chapter.key"
        class="w-rv rounded-lg border border-line bg-surface p-4"
        :style="{ '--w-rv-delay': `${0.1 + i * 0.07}s` }"
      >
        <p class="m-0 w-label text-[11px] tracking-[0.16em] text-[var(--w-mute)]">
          {{ chapter.no }}
        </p>
        <h3 class="m-0 mt-1 font-heading text-xl">{{ chapter.title }}</h3>
        <p class="m-0 mt-2 text-sm leading-snug text-[var(--w-mute)]">{{ chapter.line }}</p>
      </li>
    </ol>
  </section>
</template>
