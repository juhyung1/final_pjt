<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { useCylinder } from '../composables/useCylinder'
import { cylinderRadius, facing } from '../utils/cylinder'
import { TOOLS } from '../welcomeContent'

// 실린더 캐러셀(한 화면). 카드 아홉 장이 원통 둘레에 서 있고 끌기·버튼·옆 카드 누르기·방향키로 넘긴다.
// 정면을 볼수록 밝게, 뒤로 갈수록 어둡게 보여 준다. 뒤쪽 카드는 화면 읽기와 누르기에서 뺀다.
const COUNT = TOOLS.length
const STEP = 360 / COUNT

const { angle, current, isDragging, next, prev, onCardClick, onKeydown, handlers } =
  useCylinder(COUNT)
const faces = computed(() => TOOLS.map((_, i) => facing(angle.value, i, COUNT)))

const cardWidth = ref(300)
const cardHeight = computed(() => Math.round(cardWidth.value * 1.32))
const radius = computed(() => cylinderRadius(cardWidth.value, COUNT, 36))

// 폭과 높이를 함께 본다(낮은 화면에서 카드가 화면을 넘지 않게).
function layout() {
  const byWidth = window.innerWidth < 640 ? 210 : 300
  cardWidth.value = Math.round(Math.max(190, Math.min(byWidth, window.innerHeight * 0.36)))
}
onMounted(() => {
  layout()
  window.addEventListener('resize', layout)
})
onBeforeUnmount(() => window.removeEventListener('resize', layout))
</script>

<template>
  <section
    id="tools"
    class="relative flex min-h-[100svh] flex-col overflow-hidden bg-[var(--w-bg)] pt-24 pb-8 text-[var(--w-fg)] md:pt-28"
    aria-labelledby="tools-title"
    @keydown="onKeydown"
  >
    <div class="container">
      <p class="m-0 w-label text-[11px] tracking-[0.2em] text-[var(--w-mute)] uppercase">
        (02) Tools
      </p>
      <h2
        id="tools-title"
        class="m-0 mt-3 max-w-[18ch] font-heading text-[clamp(1.75rem,6vw,2.25rem)] leading-tight md:max-w-[24ch] md:text-[3.25rem]"
      >
        공고부터 일정까지, 지원 준비도 여기서.
      </h2>
    </div>

    <div
      class="relative flex-1 cursor-grab touch-pan-y select-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--w-accent)] active:cursor-grabbing"
      style="perspective: 1700px"
      :style="{ minHeight: `${cardHeight + 32}px` }"
      tabindex="0"
      role="group"
      aria-roledescription="캐러셀"
      aria-label="도구 카드. 좌우 방향키로 넘깁니다."
      v-on="handlers"
    >
      <!-- 원통 자체의 면이 옆 카드의 누르기를 가로채지 않게 포인터를 통과시킨다 -->
      <div
        class="pointer-events-none absolute inset-0"
        :class="{ 'motion-safe:transition-transform motion-safe:duration-500': !isDragging }"
        style="transform-style: preserve-3d"
        :style="{ transform: `translateZ(${-radius}px) rotateY(${angle}deg)` }"
      >
        <div
          v-for="(tool, i) in TOOLS"
          :key="tool.no"
          class="absolute top-1/2 left-1/2 flex flex-col justify-between border border-[rgb(11_20_38/0.3)] bg-white p-5 motion-safe:transition-[opacity,filter] motion-safe:duration-500"
          :class="faces[i]! > 0.5 ? 'pointer-events-auto' : ''"
          :style="{
            width: `${cardWidth}px`,
            height: `${cardHeight}px`,
            transform: `translate(-50%, -50%) rotateY(${i * STEP}deg) translateZ(${radius}px)`,
            opacity: 0.14 + 0.86 * faces[i]! ** 2.2,
            filter: `brightness(${0.45 + 0.55 * faces[i]!})`,
          }"
          :aria-hidden="faces[i]! > 0.5 ? undefined : true"
          :data-card="i"
          @click="onCardClick(i)"
        >
          <div
            class="flex items-start justify-between w-label text-[11px] tracking-[0.18em] text-[var(--w-mute)]"
          >
            <span>{{ tool.no }} / {{ COUNT }}</span>
            <span class="size-2 rounded-[50%] bg-[var(--w-accent)]"></span>
          </div>
          <div>
            <p
              class="m-0 font-heading leading-none text-[var(--w-accent)]"
              :style="{ fontSize: `${cardWidth * 0.36}px` }"
            >
              {{ tool.no }}
            </p>
            <h3 class="m-0 mt-3 font-heading text-xl leading-snug">{{ tool.name }}</h3>
            <p class="m-0 mt-2 text-xs leading-relaxed text-[var(--w-mute)]">{{ tool.line }}</p>
          </div>
          <p
            class="m-0 border-t border-[rgb(11_20_38/0.2)] pt-3 w-label text-[10px] tracking-[0.12em] text-[var(--w-mute)]"
          >
            {{ tool.route }}
          </p>
        </div>
      </div>
    </div>

    <div
      class="container flex flex-wrap items-center justify-between gap-3 w-label text-[11px] tracking-[0.2em] text-[var(--w-mute)] uppercase"
    >
      <div class="flex gap-2">
        <BaseButton variant="secondary" size="sm" aria-label="이전 카드" @click="prev"
          >←</BaseButton
        >
        <BaseButton variant="secondary" size="sm" aria-label="다음 카드" @click="next"
          >→</BaseButton
        >
      </div>
      <span aria-live="polite" aria-atomic="true">
        {{ TOOLS[current]!.no }} — {{ TOOLS[current]!.name }} ({{ current + 1 }} / {{ COUNT }})
      </span>
      <span aria-hidden="true">Drag · ← →</span>
    </div>
  </section>
</template>
