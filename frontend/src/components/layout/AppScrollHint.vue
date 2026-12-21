<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { scrollBehaviorValue } from '@/utils/motion'
import { shouldShowScrollHint } from '@/utils/scrollHint'

// 아래에 더 있는 화면에서 맨 위에 있을 때, 화면 아래 가운데에 작은 화살표가 튀어 "내려 보세요"를 알려 준다.
// 조금 내리면 사라지고, 누르면 한 화면 아래로 부드럽게 내려간다. 동작 줄이기 설정에서는 튀지 않는다(motion-safe).
const isShown = ref(false)
let frame = 0
let observer: ResizeObserver | undefined

function update() {
  frame = 0
  isShown.value = shouldShowScrollHint(
    window.scrollY,
    window.innerHeight,
    document.documentElement.scrollHeight,
  )
}
function schedule() {
  if (frame === 0) frame = requestAnimationFrame(update)
}
function scrollDown() {
  window.scrollBy({ top: window.innerHeight, behavior: scrollBehaviorValue() })
}

onMounted(() => {
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  // 화면 내용이 늦게 채워져 문서 길이가 바뀌는 경우도 따라간다.
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(schedule)
    observer.observe(document.body)
  }
  update()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', schedule)
  observer?.disconnect()
  if (frame !== 0) cancelAnimationFrame(frame)
})
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-4 z-header flex justify-center max-md:bottom-20 print:hidden"
  >
    <Transition name="rise">
      <button
        v-if="isShown"
        type="button"
        class="pointer-events-auto flex size-10 items-center justify-center rounded-full border border-border bg-surface text-text-muted shadow-md transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
        aria-label="아래로 내려보기"
        @click="scrollDown"
      >
        <span class="motion-safe:animate-scroll-hint"><BaseIcon name="chevron-down" /></span>
      </button>
    </Transition>
  </div>
</template>
