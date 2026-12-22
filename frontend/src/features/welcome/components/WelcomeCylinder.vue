<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { TOOLS } from '../welcomeContent'
import { cylinderRadius, facing, frontIndex, scrollAngle } from '../utils/cylinder'
import { pinnedProgress, subscribeFrame } from '../composables/useScrollEngine'

// 실린더 캐러셀. 카드 아홉 장이 원통 둘레에 서 있고, 스크롤하거나 끌면 원통이 돈다.
// 정면을 볼수록 밝고 크게, 뒤로 갈수록 어둡게 보여 준다. 놓으면 관성으로 잠시 더 돈다.
const COUNT = TOOLS.length
const STEP = 360 / COUNT

const section = ref<HTMLElement | null>(null)
const ring = ref<HTMLElement | null>(null)
const cards = ref<HTMLElement[]>([])
const current = ref(0)
const cardWidth = ref(300)
const radius = computed(() => cylinderRadius(cardWidth.value, COUNT, 36))

const drag = { offset: 0, velocity: 0, down: false, lastX: 0 }
let stop: (() => void) | null = null

function layout() {
  cardWidth.value = window.innerWidth < 640 ? 210 : 300
}

function onDown(event: PointerEvent) {
  drag.down = true
  drag.lastX = event.clientX
  drag.velocity = 0
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function onMove(event: PointerEvent) {
  if (!drag.down) return
  const dx = event.clientX - drag.lastX
  drag.lastX = event.clientX
  drag.offset += dx * 0.28
  drag.velocity = dx * 0.28
}
function onUp() {
  drag.down = false
}

onMounted(() => {
  layout()
  window.addEventListener('resize', layout)
  stop = subscribeFrame(({ vh }) => {
    if (!section.value || !ring.value) return
    if (!drag.down) {
      drag.offset += drag.velocity
      drag.velocity *= 0.94
    }
    const angle = scrollAngle(pinnedProgress(section.value, vh), COUNT) + drag.offset
    ring.value.style.transform = `translateZ(${-radius.value}px) rotateY(${angle}deg)`
    cards.value.forEach((card, i) => {
      const f = facing(angle, i, COUNT)
      card.style.opacity = String(0.14 + 0.86 * Math.pow(f, 2.2))
      card.style.filter = `brightness(${0.45 + 0.55 * f})`
    })
    const front = frontIndex(angle, COUNT)
    if (front !== current.value) current.value = front
  })
})
onBeforeUnmount(() => {
  stop?.()
  window.removeEventListener('resize', layout)
})
</script>

<template>
  <section
    id="tools"
    ref="section"
    class="relative h-[420vh] bg-[var(--w-bg)] text-[var(--w-fg)]"
    aria-labelledby="tools-title"
  >
    <div class="sticky top-0 flex h-screen flex-col overflow-hidden">
      <div class="container pt-24 md:pt-28">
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
        class="relative flex-1 cursor-grab touch-pan-y select-none active:cursor-grabbing"
        style="perspective: 1700px"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      >
        <div ref="ring" class="absolute inset-0" style="transform-style: preserve-3d">
          <div
            v-for="(tool, i) in TOOLS"
            :key="tool.no"
            :ref="
              (el) => {
                if (el) cards[i] = el as HTMLElement
              }
            "
            class="absolute top-1/2 left-1/2 flex flex-col justify-between border border-[rgb(11_20_38/0.3)] bg-white p-5 md:p-6"
            :style="{
              width: `${cardWidth}px`,
              height: `${cardWidth * 1.32}px`,
              transform: `translate(-50%, -50%) rotateY(${i * STEP}deg) translateZ(${radius}px)`,
            }"
          >
            <div
              class="flex items-start justify-between w-label text-[11px] tracking-[0.18em] text-[var(--w-mute)]"
            >
              <span>{{ tool.no }} / {{ COUNT }}</span>
              <span class="size-2 rounded-[50%] bg-[var(--w-accent)]"></span>
            </div>
            <div>
              <p
                class="m-0 font-heading text-[5.5rem] leading-none text-[var(--w-accent)] md:text-[7rem]"
              >
                {{ tool.no }}
              </p>
              <h3 class="m-0 mt-4 font-heading text-xl leading-snug md:text-2xl">
                {{ tool.name }}
              </h3>
              <p class="m-0 mt-2 text-xs leading-relaxed text-[var(--w-mute)] md:text-sm">
                {{ tool.line }}
              </p>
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
        class="container flex items-end justify-between pb-8 w-label text-[11px] tracking-[0.2em] text-[var(--w-mute)] uppercase"
      >
        <span aria-live="polite">{{ TOOLS[current].no }} — {{ TOOLS[current].name }}</span>
        <span>Drag · Scroll</span>
      </div>
    </div>
  </section>
</template>
