<script setup lang="ts">
import { ref } from 'vue'
import { TOOLS } from '../welcomeContent'
import { useInView } from '../composables/useInView'

// 함께 쓰는 도구 아홉 가지. 예전 실린더 캐러셀(스크롤로 회전)을 한 화면짜리 카드 격자로 바꿨다.
const root = ref<HTMLElement | null>(null)
const { inView } = useInView(root)
</script>

<template>
  <section
    id="tools"
    ref="root"
    class="relative scroll-mt-16 bg-[var(--w-bg)] pb-14 text-[var(--w-fg)] md:scroll-mt-20 md:pb-20"
    :class="{ 'is-in': inView }"
    aria-labelledby="tools-title"
  >
    <h2
      id="tools-title"
      class="w-rv m-0 font-heading text-[clamp(1.4rem,5.6vw,2rem)] leading-[1.35] md:text-[clamp(1.7rem,2.8vw,3rem)]"
    >
      분석 뒤에는, 이런 도구가 이어집니다.
    </h2>
    <ul class="m-0 mt-6 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3 md:mt-8">
      <li
        v-for="(tool, i) in TOOLS"
        :key="tool.no"
        class="w-rv rounded-lg border border-line bg-surface p-4"
        :style="{ '--w-rv-delay': `${0.05 + i * 0.05}s` }"
      >
        <p class="m-0 font-heading text-lg">
          <span class="mr-2 w-label text-[11px] tracking-[0.16em] text-[var(--w-accent)]">{{
            tool.no
          }}</span
          >{{ tool.name }}
        </p>
        <p class="m-0 mt-1 text-sm leading-snug text-[var(--w-mute)]">{{ tool.line }}</p>
      </li>
    </ul>
  </section>
</template>
