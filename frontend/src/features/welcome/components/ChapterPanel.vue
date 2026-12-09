<script setup lang="ts">
import type { Chapter } from '../welcomeContent'
import ChapterMock from './mocks/ChapterMock.vue'

// 한 챕터의 전체 화면 패널. 모두 밝은 바탕이고 light 에 따라 두 톤만 번갈아 쓴다. 오른쪽은 움직이는 목업이다.
defineProps<{ chapter: Chapter; light: boolean; total: number; active: boolean }>()
</script>

<template>
  <article
    class="flex h-full w-full flex-col justify-center gap-10 px-5 pt-24 pb-28 text-[var(--w-fg)] md:flex-row md:items-center md:gap-16 md:px-10"
    :style="{ background: light ? '#f4f7fc' : '#e9effa', '--w-bg': light ? '#f4f7fc' : '#e9effa' }"
  >
    <div class="md:w-1/2">
      <p class="m-0 w-label text-[11px] tracking-[0.2em] uppercase opacity-60">
        ({{ chapter.no }} / {{ String(total).padStart(2, '0') }})
      </p>
      <h3 class="m-0 mt-4 font-heading text-[clamp(4rem,12vw,10rem)] leading-none">
        {{ chapter.title }}
      </h3>
      <p
        class="m-0 mt-6 max-w-[22ch] font-heading text-xl leading-snug md:mt-10 md:text-[1.875rem]"
      >
        {{ chapter.line }}
      </p>
      <p class="m-0 mt-5 max-w-[46ch] text-sm leading-relaxed opacity-70 md:text-md">
        {{ chapter.note }}
      </p>
    </div>
    <!-- 목업은 너비를 채우고 높이는 440:340 비율로 정해진다. 어느 폭에서도 scale 로 맞춘다 -->
    <div class="mx-auto w-full max-w-[min(92vw,640px,calc(56vh*1.294))] md:w-1/2">
      <ChapterMock :kind="chapter.key" :active="active" />
    </div>
  </article>
</template>
