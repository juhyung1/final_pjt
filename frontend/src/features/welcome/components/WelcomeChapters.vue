<script setup lang="ts">
import { ref } from 'vue'
import { useInView } from '../composables/useInView'
import { CHAPTERS } from '../welcomeContent'
import ChapterMock from './mocks/ChapterMock.vue'

// 일곱 기능을 한 화면에서 탭으로 넘겨 본다. 왼쪽에서 기능을 고르면 오른쪽 목업이 그 기능을 시연한다.
// 고른 탭의 진행 막대(CSS 애니메이션)가 다 차면 다음 탭으로 넘어간다. 시간을 재는 코드는 따로 두지 않는다.
// 탭 목록에 마우스를 올리거나 키보드 초점이 있거나 화면 밖이면 막대가 멈춘다. 동작 줄이기에서는 저절로 넘어가지 않는다.
const COUNT = CHAPTERS.length
const current = ref(0)
const tabs = ref<HTMLButtonElement[]>([])
const body = ref<HTMLElement | null>(null)
const { inView } = useInView(body, '0px', { threshold: 0.3, once: false })

const select = (index: number) => (current.value = (index + COUNT) % COUNT)

function onKeydown(event: KeyboardEvent) {
  const targets: Record<string, number> = {
    ArrowDown: current.value + 1,
    ArrowRight: current.value + 1,
    ArrowUp: current.value - 1,
    ArrowLeft: current.value - 1,
    Home: 0,
    End: COUNT - 1,
  }
  const target = targets[event.key]
  if (target === undefined || event.altKey || event.ctrlKey || event.metaKey) return
  event.preventDefault()
  select(target)
  tabs.value[current.value]?.focus()
}
</script>

<template>
  <section
    id="flow"
    class="flex min-h-[100svh] flex-col bg-surface text-[var(--w-fg)]"
    aria-labelledby="flow-title"
  >
    <h2 id="flow-title" class="sr-only">Fitroute의 일곱 단계</h2>
    <div
      ref="body"
      class="container grid flex-1 content-center items-center gap-8 pt-24 pb-16 md:grid-cols-12 md:gap-12 lg:gap-16 [@media(max-height:600px)]:pt-20 [@media(max-height:600px)]:pb-8"
    >
      <div
        class="tabs flex flex-wrap gap-2 break-keep md:col-span-5 md:flex-col md:flex-nowrap md:gap-0"
        :class="{ 'is-paused': !inView }"
        role="tablist"
        aria-label="기능"
        @keydown="onKeydown"
      >
        <button
          v-for="(chapter, i) in CHAPTERS"
          :id="`flow-tab-${chapter.key}`"
          :key="chapter.key"
          ref="tabs"
          type="button"
          role="tab"
          class="tab relative cursor-pointer text-left max-md:rounded-full max-md:border max-md:px-3 max-md:py-2 md:w-full md:border-t md:border-line md:py-3.5 [@media(max-height:600px)]:md:py-1.5"
          :class="
            i === current
              ? 'text-[var(--w-fg)] max-md:border-[var(--w-accent)] max-md:bg-primary-50 max-md:text-[var(--w-accent)]'
              : 'text-[var(--w-mute)] max-md:border-line hover:text-[var(--w-fg)]'
          "
          :aria-selected="i === current"
          :aria-label="chapter.title"
          aria-controls="flow-panel"
          :tabindex="i === current ? 0 : -1"
          @click="select(i)"
        >
          <span
            v-if="i === current"
            class="tab-bar absolute -top-px left-0 h-0.5 w-full origin-left bg-[var(--w-accent)] max-md:hidden"
            @animationend="select(i + 1)"
          ></span>
          <span class="block font-heading text-sm md:text-xl [@media(max-height:600px)]:md:text-lg">
            {{ chapter.title }}
          </span>
          <!-- 접힌 설명은 grid 행 높이를 0fr ↔ 1fr 로 바꿔 부드럽게 펼친다 -->
          <span
            class="grid max-md:hidden motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300"
            :class="i === current ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
          >
            <span class="overflow-hidden">
              <span class="block pt-2 text-lg font-bold">{{ chapter.line }}</span>
              <span
                class="block min-h-[3.4em] pt-1 text-sm leading-relaxed text-[var(--w-mute)] [@media(max-height:600px)]:hidden"
              >
                {{ chapter.note }}
              </span>
            </span>
          </span>
        </button>
      </div>

      <div
        id="flow-panel"
        class="md:col-span-7"
        role="tabpanel"
        :aria-labelledby="`flow-tab-${CHAPTERS[current]!.key}`"
      >
        <!-- 넓은 화면에서는 탭 안에 설명이 보이므로 화면 읽기에만 준다 -->
        <div class="mb-6 min-h-[8.5em] break-keep md:sr-only">
          <p class="m-0 font-heading text-xl">{{ CHAPTERS[current]!.line }}</p>
          <p class="m-0 mt-2 text-sm leading-relaxed text-[var(--w-mute)]">
            {{ CHAPTERS[current]!.note }}
          </p>
        </div>
        <div :key="current" class="mock mx-auto w-full max-w-[min(100%,calc(72svh*1.294))] md:mr-0">
          <ChapterMock :kind="CHAPTERS[current]!.key" :active="inView" />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  /* 목업 시연 한 바퀴(약 7초)가 끝나고 처음으로 돌아가기 전에 넘어간다 */
  .tab-bar {
    animation: tab-fill 8.4s linear;
  }
  .tabs:is(.is-paused, :hover, :has(:focus-visible)) .tab-bar {
    animation-play-state: paused;
  }
  .mock {
    animation: mock-in 0.45s ease-out;
  }
}
/* 좁은 화면에서는 막대가 안 보여(display: none) 애니메이션도 돌지 않는다. 직접 눌러서 넘긴다 */
@keyframes tab-fill {
  from {
    transform: scaleX(0);
  }
}
@keyframes mock-in {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}
</style>
