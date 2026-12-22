<script setup lang="ts">
import { ref } from 'vue'
import { useInView } from '../composables/useInView'
import type { Chapter } from '../welcomeContent'
import ChapterMock from './mocks/ChapterMock.vue'

// 한 챕터의 구간. 홀수·짝수는 바탕(흰색·연한 파랑)을 번갈아 쓰고, 넓은 화면에서는 글과 목업의 좌우도 바꾼다.
// 낮은 화면(높이 600px 이하, 가로로 든 휴대폰 등)에서는 가로로 놓고 보조 설명은 숨긴다. 내용이 더 길면 구간이 늘어난다.
defineProps<{ chapter: Chapter; even: boolean; total: number }>()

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
      class="container flex flex-1 flex-col justify-center gap-10 pt-24 pb-16 md:flex-row md:items-center md:gap-16 [@media(max-height:600px)]:flex-row [@media(max-height:600px)]:items-center [@media(max-height:600px)]:gap-6 [@media(max-height:600px)]:pt-20 [@media(max-height:600px)]:pb-8"
      :class="{ 'is-in': isEntered }"
    >
      <div class="rise md:w-1/2 [@media(max-height:600px)]:w-1/2" :class="even ? 'md:order-2' : ''">
        <p class="m-0 w-label text-[11px] tracking-[0.2em] uppercase opacity-60">
          ({{ chapter.no }} / {{ String(total).padStart(2, '0') }})
        </p>
        <h3
          class="m-0 mt-4 font-heading text-[clamp(4rem,12vw,10rem)] leading-none [@media(max-height:600px)]:mt-2 [@media(max-height:600px)]:text-[clamp(2rem,12vh,3.5rem)]"
        >
          {{ chapter.title }}
        </h3>
        <p
          class="m-0 mt-6 max-w-[22ch] font-heading text-xl leading-snug md:mt-10 md:text-[1.875rem] [@media(max-height:600px)]:mt-3 [@media(max-height:600px)]:text-lg"
        >
          {{ chapter.line }}
        </p>
        <p
          class="m-0 mt-5 max-w-[46ch] text-sm leading-relaxed opacity-70 md:text-md [@media(max-height:600px)]:hidden"
        >
          {{ chapter.note }}
        </p>
      </div>
      <!-- 목업은 너비를 채우고 높이는 440:340 비율로 정해진다. 어느 폭에서도 scale 로 맞춘다 -->
      <div
        ref="mock"
        class="rise rise--late mx-auto w-full max-w-[min(92vw,640px,calc(56vh*1.294))] md:w-1/2 [@media(max-height:600px)]:w-1/2 [@media(max-height:600px)]:max-w-[calc(64vh*1.294)]"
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
