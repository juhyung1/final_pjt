<script setup lang="ts">
import type { Chapter } from '../welcomeContent'
import ChapterMock from './mocks/ChapterMock.vue'

// 낮은 화면(높이 600px 이하, 가로로 든 휴대폰 등)에서는 세로로 쌓으면 고정 높이 패널을 넘쳐 잘리므로
// 가로 배치로 바꾸고 보조 설명은 숨긴다(제목·한 줄 설명·목업은 남는다).
// 한 챕터의 전체 화면 패널. 모두 밝은 바탕이고 light 에 따라 두 톤만 번갈아 쓴다. 오른쪽은 움직이는 목업이다.
defineProps<{ chapter: Chapter; light: boolean; total: number; active: boolean }>()
</script>

<template>
  <article
    class="h-full w-full text-[var(--w-fg)]"
    :style="{ background: light ? '#f4f7fc' : '#e9effa', '--w-bg': light ? '#f4f7fc' : '#e9effa' }"
  >
    <div
      class="container flex h-full flex-col justify-center gap-10 pt-24 pb-28 md:flex-row md:items-center md:gap-16 [@media(max-height:600px)]:flex-row [@media(max-height:600px)]:items-center [@media(max-height:600px)]:gap-6 [@media(max-height:600px)]:pt-16 [@media(max-height:600px)]:pb-12"
    >
      <div class="md:w-1/2 [@media(max-height:600px)]:w-1/2">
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
        class="mx-auto w-full max-w-[min(92vw,640px,calc(56vh*1.294))] md:w-1/2 [@media(max-height:600px)]:w-1/2 [@media(max-height:600px)]:max-w-[calc(64vh*1.294)]"
      >
        <ChapterMock :kind="chapter.key" :active="active" />
      </div>
    </div>
  </article>
</template>
