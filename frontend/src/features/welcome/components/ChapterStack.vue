<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { CHAPTERS } from '../welcomeContent'
import ChapterMock from './mocks/ChapterMock.vue'

// 좁은 화면(1024px 미만)의 일곱 기능. 고르는 목록 대신 기능마다 설명과 패널을 세로로 쌓고, 화면 가운데에 온 기능만 또렷하게 보여 주며 시연한다.
// 가운데 가로선에 걸친 항목을 IntersectionObserver 로 찾는다(스크롤 이벤트를 쓰지 않는다). 선의 높이는 % 대신 창 높이로 계산한다(useInView 와 같은 이유). 동작 줄이기에서는 흐리게 하지 않는다.
const items = ref<HTMLElement[]>([])
const current = ref(-1)
let io: IntersectionObserver | null = null

function observe() {
  io?.disconnect()
  const half = Math.floor((window.innerHeight - 1) / 2)
  io = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const index = items.value.indexOf(target as HTMLElement)
        if (isIntersecting) current.value = index
        else if (current.value === index) current.value = -1
      }
    },
    { rootMargin: `-${half}px 0px -${half}px 0px` },
  )
  items.value.forEach((item) => io?.observe(item))
}

onMounted(() => {
  observe()
  window.addEventListener('resize', observe)
})
onBeforeUnmount(() => {
  io?.disconnect()
  window.removeEventListener('resize', observe)
})
</script>

<template>
  <ol class="mx-auto m-0 w-full max-w-[42rem] list-none p-0 break-keep">
    <li
      v-for="(chapter, i) in CHAPTERS"
      :key="chapter.key"
      :id="`flow-${chapter.key}`"
      ref="items"
      class="scroll-mt-(--header-height) border-b border-[rgb(11_20_38/0.16)] py-8 first:pt-0 last:border-b-0 last:pb-0 motion-safe:transition-opacity motion-safe:duration-300"
      :class="{ 'motion-safe:opacity-40': i !== current }"
    >
      <h3 class="m-0 flex items-center gap-3 font-heading text-[1.125rem]">
        <BaseIcon :name="chapter.icon" class="size-5.5 text-[var(--w-accent)]" />
        {{ chapter.title }}
      </h3>
      <p class="m-0 mt-3 text-md font-bold">{{ chapter.line }}</p>
      <p class="m-0 mt-1 text-sm leading-relaxed text-[var(--w-mute)]">{{ chapter.note }}</p>
      <div class="chapter-panel mt-6 grid aspect-[5/4] place-items-center rounded-[3rem]">
        <div class="w-[84%] rounded-[1.25rem] bg-white/35 p-1.5">
          <ChapterMock :kind="chapter.key" :active="i === current" />
        </div>
      </div>
    </li>
  </ol>
</template>
