<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseTooltip from '@/components/common/BaseTooltip.vue'
import { useAuthStore } from '@/stores/auth'
import { shouldShowBackToTop } from '@/utils/backToTop'
import { cn } from '@/utils/cn'
import { scrollBehaviorValue } from '@/utils/motion'

// 긴 목록 화면(라우트 meta.backToTop)에서 한 화면 넘게 내려왔을 때 오른쪽 아래에 뜨는 "맨 위로" 버튼.
// 로그인했으면 AI 도우미 열기 버튼(56) 바로 위, 모바일에서는 하단 탭바(64)도 피해서 놓는다.
const route = useRoute()
const auth = useAuthStore()
const isScrolledDown = ref(false)
let frame = 0

function update() {
  frame = 0
  isScrolledDown.value = shouldShowBackToTop(window.scrollY, window.innerHeight)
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

const isShown = computed(() => route.meta.backToTop === true && isScrolledDown.value)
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
