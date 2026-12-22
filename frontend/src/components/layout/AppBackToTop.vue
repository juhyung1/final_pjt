<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseTooltip from '@/components/common/BaseTooltip.vue'
import { useAuthStore } from '@/stores/auth'
import { shouldShowBackToTop } from '@/utils/backToTop'
import { cn } from '@/utils/cn'
import { scrollBehaviorValue } from '@/utils/motion'

// 어느 화면이든 조금 내려오면(BACK_TO_TOP_MIN_PX) 오른쪽 아래에 뜨는 "맨 위로" 버튼. AppLayout 이 모든 화면에 한 번 그린다.
// 로그인했으면 AI 도우미 열기 버튼(56) 바로 위, 모바일에서는 하단 탭바(64)도 피해서 놓는다.
const auth = useAuthStore()
const isShown = ref(false)
let frame = 0

function update() {
  frame = 0
  isShown.value = shouldShowBackToTop(window.scrollY)
}
function onScroll() {
  if (frame === 0) frame = requestAnimationFrame(update)
}
function toTop() {
  window.scrollTo({ top: 0, behavior: scrollBehaviorValue() })
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  update()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  if (frame !== 0) cancelAnimationFrame(frame)
})
</script>

<template>
  <div
    :class="
      cn(
        'pointer-events-none fixed right-4 z-header flex justify-end md:right-8 print:hidden',
        auth.isLoggedIn ? 'bottom-37 md:bottom-25' : 'bottom-6 md:bottom-8',
      )
    "
  >
    <BaseTooltip v-slot="{ describedby }" text="맨 위로">
      <Transition name="rise">
        <button
          v-if="isShown"
          type="button"
          class="pointer-events-auto flex size-11 items-center justify-center rounded-full border border-border bg-surface text-text shadow-md transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
          aria-label="맨 위로"
          :aria-describedby="describedby"
          @click="toTop"
        >
          <BaseIcon name="arrow-up" />
        </button>
      </Transition>
    </BaseTooltip>
  </div>
</template>
