<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { CHAPTERS } from '../welcomeContent'
import { clamp01, easeInOutCubic } from '../utils/genie'
import {
  pinnedProgress,
  prefersReducedMotion,
  subscribeFrame,
} from '../composables/useScrollEngine'
import ChapterPanel from './ChapterPanel.vue'

// 일곱 장의 패널이 쌓여 있고, 스크롤하면 다음 패널이 아래에서 위로 클립패스 창처럼 열려 이전 패널을 덮는다(와이프).
// 패널은 구간의 절반 동안 가만히 읽히고 나머지 절반에서 바뀐다. 지니 모양은 utils/genie.ts 에 남겨 두었다.
const COUNT = CHAPTERS.length
const HOLD = 0.5
const SLOT_PITCH = 52 // 아래 번호 줄의 칸 너비(px)

const section = ref<HTMLElement | null>(null)
const panels = ref<HTMLElement[]>([])
const active = ref(0)
const reduced = prefersReducedMotion()
let stop: (() => void) | null = null

onMounted(() => {
  stop = subscribeFrame(({ vh }) => {
    if (!section.value) return
    const t = pinnedProgress(section.value, vh) * (COUNT - 1)
    // 패널 i 가 다음 패널에 덮여 가는 정도 g[i](0~1).
    const gs = CHAPTERS.map((_, i) => {
      if (i === COUNT - 1) return 0
      const g = clamp01((t - i - HOLD) / (1 - HOLD))
      return reduced ? (g > 0.5 ? 1 : 0) : g
    })
    panels.value.forEach((panel, i) => {
      // 다음 패널(위에 쌓임)이 아래에서 위로 사각형 창처럼 열리고, 덮이는 패널은 살짝 위로 밀린다.
      const open = i === 0 ? 1 : easeInOutCubic(gs[i - 1]!)
      panel.style.clipPath = open >= 1 ? 'none' : `inset(${((1 - open) * 100).toFixed(2)}% 0 0 0)`
      panel.style.transform = `translateY(${-5 * easeInOutCubic(gs[i]!)}vh)`
      panel.style.visibility = open <= 0 ? 'hidden' : 'visible'
    })
    const next = Math.min(COUNT - 1, Math.floor(t + 0.2))
    if (next !== active.value) active.value = next
  })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <section
    id="flow"
    ref="section"
    class="relative"
    :style="{ height: `${COUNT * 100}vh` }"
    aria-labelledby="flow-title"
  >
    <h2 id="flow-title" class="sr-only">Fitroute의 일곱 단계</h2>
    <div class="sticky top-0 h-screen overflow-hidden bg-[var(--w-bg)]">
      <div
        v-for="(chapter, i) in CHAPTERS"
        :key="chapter.key"
        :ref="
          (el) => {
            if (el) panels[i] = el as HTMLElement
          }
        "
        class="absolute inset-0 will-change-transform"
        :style="{ zIndex: i + 1 }"
      >
        <ChapterPanel
          :chapter="chapter"
          :light="i % 2 === 0"
          :total="COUNT"
          :active="active === i"
        />
      </div>

      <ol
        class="pointer-events-none absolute inset-x-0 bottom-5 z-20 m-0 flex list-none justify-center p-0 text-white mix-blend-difference"
        aria-label="진행 단계"
      >
        <li
          v-for="(chapter, i) in CHAPTERS"
          :key="chapter.key"
          class="flex h-7 items-center justify-center w-label text-[10px] tracking-[0.12em]"
          :style="{ width: `${SLOT_PITCH}px` }"
        >
          <span
            class="block border-b py-1 transition-opacity duration-300"
            :class="active === i ? 'border-white opacity-100' : 'border-transparent opacity-40'"
            :aria-current="active === i ? 'step' : undefined"
            >{{ chapter.no }}</span
          >
        </li>
      </ol>
    </div>
  </section>
</template>
