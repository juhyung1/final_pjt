<script setup lang="ts">
import { ref } from 'vue'
import { useInView } from '../composables/useInView'
import type { Chapter } from '../welcomeContent'
import ChapterMock from './mocks/ChapterMock.vue'

// 한 챕터의 구간. 홀수·짝수는 바탕(흰색·연한 파랑)을 번갈아 쓰고, 넓은 화면에서는 글과 목업의 좌우도 바꾼다.
// 낮은 화면(높이 600px 이하, 가로로 든 휴대폰 등)에서는 가로로 놓고 보조 설명은 숨긴다. 내용이 더 길면 구간이 늘어난다.
defineProps<{ chapter: Chapter; even: boolean }>()

const body = ref<HTMLElement | null>(null)
const mock = ref<HTMLElement | null>(null)
// 글·목업은 처음 들어올 때 한 번 떠오르고, 목업 시연은 화면에 보이는 동안에만 재생한다.
const { inView: isEntered } = useInView(body, '0px', { threshold: 0.2 })
const { inView: isPlaying } = useInView(mock, '0px', { threshold: 0.5, once: false })
</script>

<template>
  <article
    class="flex min-h-[100svh] w-full flex-col text-[var(--w-fg)]"
    :class="even ? 'bg-primary-50' : 'bg-surface'"
  >
    <div
      ref="body"
      class="container grid flex-1 content-center items-center gap-10 pt-24 pb-16 md:grid-cols-12 md:gap-12 lg:gap-16 [@media(max-height:600px)]:grid-cols-12 [@media(max-height:600px)]:gap-6 [@media(max-height:600px)]:pt-20 [@media(max-height:600px)]:pb-8"
      :class="{ 'is-in': isEntered }"
    >
      <div
        class="rise break-keep md:col-span-5 [@media(max-height:600px)]:col-span-5"
        :class="even ? 'md:order-2' : ''"
      >
        <p class="m-0 font-heading text-lg text-[var(--w-accent)] md:text-xl">
          {{ chapter.title }}
        </p>
        <h3
          class="m-0 mt-3 font-heading text-[clamp(1.75rem,7vw,2.25rem)] leading-tight text-balance md:text-[clamp(1.75rem,3.3vw,3rem)] md:leading-tight [@media(max-height:600px)]:text-2xl"
        >
          {{ chapter.line }}
        </h3>
        <p
          class="m-0 mt-5 max-w-[40ch] text-sm leading-relaxed text-[var(--w-mute)] md:text-md [@media(max-height:600px)]:hidden"
        >
          {{ chapter.note }}
        </p>
      </div>
      <!-- 목업이 주인공이라 글(5칸)보다 넓게(7칸) 둔다. 높이는 440:340 비율로 정해지고 화면 높이를 넘지 않게 줄인다 -->
      <div
        ref="mock"
        class="rise rise--late mx-auto w-full max-w-[min(100%,calc(70svh*1.294))] md:col-span-7 [@media(max-height:600px)]:col-span-7 [@media(max-height:600px)]:max-w-[calc(64svh*1.294)]"
        :class="even ? 'md:ml-0' : 'md:mr-0'"
      >
        <ChapterMock :kind="chapter.key" :active="isPlaying" />
      </div>
    </div>
  </article>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .rise {
    opacity: 0;
    transform: translateY(24px);
    transition:
      opacity 0.6s ease-out,
      transform 0.6s ease-out;
  }
  .rise--late {
    transition-delay: 0.12s;
  }
  .is-in .rise {
    opacity: 1;
    transform: none;
  }
}
</style>
