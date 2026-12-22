<script setup lang="ts">
import { ref } from 'vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import type { IconName } from '@/utils/icons'
import { useInView } from '../composables/useInView'
import { CHAPTERS, type Chapter } from '../welcomeContent'
import ChapterMock from './mocks/ChapterMock.vue'

// 일곱 기능을 한 화면에서 넘겨 본다. 왼쪽 네모 패널에서 고른 기능의 목업이 시연되고, 오른쪽 목록은 고른 줄만 펼쳐진다.
// 배치와 시간은 calendly.com 의 "Actionable recaps" 구간을 참고했다(패널 580 : 간격 80 : 목록 540, 흐린 줄 → 또렷한 줄 0.15초, 펼침 0.25초, 패널 교차 0.3초).
// 고른 줄 아래 선이 차오르고, 다 차면(animationend) 다음 기능으로 넘어간다. 키보드 초점이 있거나 화면 밖이면 멈춘다. 동작 줄이기에서는 저절로 넘어가지 않는다.
const ICON: Record<Chapter['key'], IconName> = {
  record: 'pencil',
  checkin: 'check',
  matrix: 'chart',
  brief: 'sparkle',
  proposal: 'flask',
  retro: 'comment',
  compare: 'activity',
}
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
      class="container flex flex-1 flex-col justify-center pt-20 pb-10 md:pt-[4.5rem] md:pb-0"
    >
      <div
        class="grid w-full items-center gap-6 md:grid-cols-[580fr_540fr] md:gap-10 lg:gap-[calc(var(--w-u)*80)]"
      >
        <!-- 좁은 화면에서는 기능 고르기 → 설명 → 패널 순서다 -->
        <div
          class="tabs flex flex-wrap gap-2 break-keep md:order-2 md:flex-col md:flex-nowrap md:gap-0"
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
            class="tab relative cursor-pointer text-left max-md:rounded-full max-md:border max-md:px-3 max-md:py-2 md:w-full md:py-[calc(var(--w-u)*18)] md:motion-safe:transition-opacity md:motion-safe:duration-150 [@media(max-height:700px)]:md:py-2"
            :class="
              i === current
                ? 'is-current max-md:border-transparent max-md:bg-primary-100'
                : 'max-md:border-line max-md:text-[var(--w-mute)] md:opacity-60 md:hover:opacity-100'
            "
            :aria-selected="i === current"
            :aria-label="chapter.title"
            aria-controls="flow-panel"
            :tabindex="i === current ? 0 : -1"
            @click="select(i)"
          >
            <span
              class="flex items-center gap-3 font-heading text-sm md:text-[calc(var(--w-u)*20)]"
            >
              <BaseIcon
                :name="ICON[chapter.key]"
                class="size-[calc(var(--w-u)*22)] max-md:hidden"
                :class="{ 'text-[var(--w-accent)]': i === current }"
              />
              {{ chapter.title }}
            </span>
            <!-- 접힌 설명은 grid 행 높이를 0fr ↔ 1fr 로 바꿔 부드럽게 펼친다 -->
            <span
              class="grid max-md:hidden motion-safe:transition-[grid-template-rows] motion-safe:duration-250"
              :class="i === current ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
            >
              <span class="overflow-hidden">
                <span class="block pt-3 text-md font-bold">{{ chapter.line }}</span>
                <span
                  class="block min-h-[3.4em] pt-1 text-sm leading-relaxed text-[var(--w-mute)] [@media(max-height:600px)]:hidden"
                >
                  {{ chapter.note }}
                </span>
              </span>
            </span>
            <span
              class="absolute inset-x-0 bottom-0 h-0.5 bg-[rgb(11_20_38/0.16)] max-md:hidden"
              aria-hidden="true"
            >
              <span
                v-if="i === current"
                class="tab-line block h-full origin-left bg-[var(--w-accent)]"
                @animationend="select(i + 1)"
              ></span>
            </span>
          </button>
        </div>

        <div
          id="flow-panel"
          class="md:order-1"
          role="tabpanel"
          :aria-labelledby="`flow-tab-${CHAPTERS[current]!.key}`"
        >
          <!-- 넓은 화면에서는 목록 안에 설명이 보이므로 화면 읽기에만 준다 -->
          <div class="mb-6 min-h-[8.5em] break-keep md:sr-only">
            <p class="m-0 font-heading text-xl">{{ CHAPTERS[current]!.line }}</p>
            <p class="m-0 mt-2 text-sm leading-relaxed text-[var(--w-mute)]">
              {{ CHAPTERS[current]!.note }}
            </p>
          </div>
          <div
            class="panel mx-auto grid aspect-square w-full max-w-[min(100%,calc(100svh-7rem))] place-items-center overflow-hidden rounded-[clamp(2rem,calc(var(--w-u)*64),6.5rem)] max-md:aspect-[5/4]"
          >
            <Transition name="swap">
              <div
                :key="current"
                class="col-start-1 row-start-1 w-[84%] rounded-[calc(var(--w-u)*20)] bg-white/35 p-[calc(var(--w-u)*6)]"
              >
                <ChapterMock :kind="CHAPTERS[current]!.key" :active="inView" />
              </div>
            </Transition>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 패널 바탕: 브랜드 파랑에서 옅은 하늘·보라로 번지는 색 */
.panel {
  background:
    radial-gradient(90% 70% at 0% 62%, #dfe6ff 0%, transparent 70%),
    radial-gradient(80% 70% at 100% 100%, #b9b4ff 0%, transparent 72%),
    linear-gradient(170deg, #2b46c8 0%, #5f7df5 38%, #a9c0ff 100%);
}
@media (prefers-reduced-motion: no-preference) {
  /* 목업 시연 한 바퀴(약 7초)가 끝나고 처음으로 돌아가기 전에 넘어간다. 좁은 화면에서는 선이 없어 직접 눌러서만 넘긴다 */
  .tab-line {
    animation: line-fill 8.4s linear;
  }
  .tabs:is(.is-paused, :has(:focus-visible)) .tab-line {
    animation-play-state: paused;
  }
  .swap-enter-active,
  .swap-leave-active {
    transition: opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  }
}
.swap-enter-from,
.swap-leave-to {
  opacity: 0;
}
@keyframes line-fill {
  from {
    transform: scaleX(0);
  }
}
</style>
