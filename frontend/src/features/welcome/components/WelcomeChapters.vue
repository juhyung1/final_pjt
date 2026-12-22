<script setup lang="ts">
import { ref } from 'vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useInView } from '../composables/useInView'
import { CHAPTERS } from '../welcomeContent'
import ChapterStack from './ChapterStack.vue'
import ChapterMock from './mocks/ChapterMock.vue'

// 일곱 기능을 한 화면에서 넘겨 본다. 왼쪽 네모 패널에서 고른 기능의 목업이 시연되고, 오른쪽 목록은 고른 줄만 펼쳐진다.
// 배치와 시간은 calendly.com 의 "Actionable recaps" 구간을 참고했다(패널 580 : 목록 540, 간격은 104px 로 조금 더 넓게, 흐린 줄 → 또렷한 줄 0.15초, 펼침 0.25초, 패널 교차 0.3초).
// 크기는 참고한 구간처럼 어느 모니터에서나 고정이다(전체 1200px). 1024px 보다 좁으면 목록 대신 세로로 쌓는다(ChapterStack).
// 고른 줄 아래 선이 차오르고, 다 차면(animationend) 다음 기능으로 넘어간다. 키보드 초점이 있거나 화면 밖이면 멈춘다. 동작 줄이기에서는 저절로 넘어가지 않는다.
const isWide = useMediaQuery('(min-width: 1024px)')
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
  <!-- TOOLS·START 처럼 한 화면을 채우고 가운데에 둔다. 상단 메뉴로 왔을 때 상단바 아래 간격이 셋 다 비슷해 보인다 -->
  <section
    id="flow"
    class="chapters flex flex-col justify-center bg-surface text-[var(--w-fg)] lg:min-h-[100svh]"
    aria-labelledby="flow-title"
  >
    <h2 id="flow-title" class="sr-only">Fitroute의 일곱 단계</h2>
    <div
      ref="body"
      class="container pt-24 pb-16 md:pt-32 lg:pt-24 lg:pb-6 [@media(min-height:800px)]:lg:pb-24 [@media(max-height:700px)]:lg:pt-22 [@media(max-height:700px)]:lg:pb-10"
    >
      <ChapterStack v-if="!isWide" />
      <div
        v-else
        class="mx-auto grid max-w-300 grid-cols-[580fr_540fr] items-center gap-18 xl:gap-26"
      >
        <div
          id="flow-panel"
          role="tabpanel"
          :aria-labelledby="`flow-tab-${CHAPTERS[current]!.key}`"
        >
          <div
            class="chapter-panel mx-auto grid aspect-square w-full max-w-[min(100%,calc(100svh-7rem))] place-items-center rounded-[4rem]"
          >
            <Transition name="swap">
              <div
                :key="current"
                class="col-start-1 row-start-1 w-[78%] rounded-[1.25rem] bg-white/35 p-1.5"
              >
                <ChapterMock :kind="CHAPTERS[current]!.key" :active="inView" />
              </div>
            </Transition>
          </div>
        </div>

        <div
          class="tabs flex flex-col break-keep"
          :class="{ 'is-paused': !inView }"
          role="tablist"
          aria-label="기능"
          aria-orientation="vertical"
          @keydown="onKeydown"
        >
          <button
            v-for="(chapter, i) in CHAPTERS"
            :id="`flow-tab-${chapter.key}`"
            :key="chapter.key"
            ref="tabs"
            type="button"
            role="tab"
            class="relative cursor-pointer py-4.5 text-left motion-safe:transition-opacity motion-safe:duration-150 [@media(max-height:700px)]:py-2.5"
            :class="{ 'opacity-60 hover:opacity-100': i !== current }"
            :aria-selected="i === current"
            :aria-label="chapter.title"
            aria-controls="flow-panel"
            :tabindex="i === current ? 0 : -1"
            @click="select(i)"
          >
            <span class="flex items-center gap-3 font-heading text-[1.25rem] leading-7">
              <BaseIcon
                :name="chapter.icon"
                class="size-5.5"
                :class="{ 'text-[var(--w-accent)]': i === current }"
              />
              {{ chapter.title }}
            </span>
            <!-- 접힌 설명은 grid 행 높이를 0fr ↔ 1fr 로 바꿔 부드럽게 펼친다 -->
            <span
              class="grid motion-safe:transition-[grid-template-rows] motion-safe:duration-250"
              :class="i === current ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
            >
              <span class="overflow-hidden">
                <span class="block pt-3 text-[1.0625rem] font-bold">{{ chapter.line }}</span>
                <span
                  class="block min-h-[3.4em] pt-1 text-md leading-relaxed text-[var(--w-mute)] [@media(max-height:600px)]:hidden"
                >
                  {{ chapter.note }}
                </span>
              </span>
            </span>
            <span
              class="absolute inset-x-0 bottom-0 h-0.5 bg-[rgb(11_20_38/0.16)]"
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
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 패널 바탕: 브랜드 파랑에서 옅은 하늘·보라로 번지는 색(좁은 화면의 ChapterStack 도 함께 쓴다) */
.chapters :deep(.chapter-panel) {
  background:
    radial-gradient(90% 70% at 0% 62%, #dfe6ff 0%, transparent 70%),
    radial-gradient(80% 70% at 100% 100%, #b9b4ff 0%, transparent 72%),
    linear-gradient(170deg, #2b46c8 0%, #5f7df5 38%, #a9c0ff 100%);
}
@media (prefers-reduced-motion: no-preference) {
  /* 목업 시연 한 바퀴(약 7초)가 끝나고 처음으로 돌아가기 전에 넘어간다 */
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
