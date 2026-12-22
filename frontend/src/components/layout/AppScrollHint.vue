<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { useAuthStore } from '@/stores/auth'
import { cn } from '@/utils/cn'
import { scrollBehaviorValue } from '@/utils/motion'
import { coversControl, shouldShowScrollHint, TEXT_ENTRY_SELECTOR } from '@/utils/scrollHint'

// 아래에 더 있는 화면에서 맨 위에 있을 때, 화면 아래 가운데에 작은 화살표가 튀어 "내려 보세요"를 알려 준다.
// 조금 내리거나 끝에 닿으면 사라지고, 누르면 한 화면 아래로 부드럽게 내려간다. 동작 줄이기 설정에서는 튀지 않는다(motion-safe).
// 본문 조작을 막지 않는다: 아래에 링크·버튼·입력칸이 깔리면 흐리게 두고 클릭을 통과시키고(키보드로는 그대로 누를 수 있다),
// 글을 넣는 동안에는 숨긴다. 층은 상단바보다 아래(z-sticky)라서 펼친 전체 메뉴·탭바·AI 도우미 창에 가려진다.
const route = useRoute()
const auth = useAuthStore()
// 모바일에서 하단 탭바나 폼의 제출 버튼 줄이 있는 화면(로그인한 회원의 일반 화면)은 그 위에 놓는다.
const isRaised = computed(
  () => auth.isLoggedIn && route.meta.layout !== 'landing' && route.meta.layout !== 'auth',
)

const isShown = ref(false)
const isCovering = ref(false)
const slotRef = ref<HTMLElement | null>(null)
let frame = 0
let resizeObserver: ResizeObserver | undefined
let mutationObserver: MutationObserver | undefined
// 스크롤 없이도 표시 아래의 내용이나 초점이 바뀌는 때
const DOCUMENT_EVENTS = ['focusin', 'focusout', 'transitionend', 'animationend']

function isOverControl(): boolean {
  const slot = slotRef.value
  if (!slot) return false
  const box = slot.getBoundingClientRect()
  return coversControl(
    box.left + box.width / 2,
    box.top + box.height / 2,
    box.height * 0.4,
    (x, y) => document.elementsFromPoint(x, y).find((el) => !slot.contains(el)) ?? null,
  )
}
function update() {
  frame = 0
  const isTyping = document.activeElement?.matches(TEXT_ENTRY_SELECTOR) === true
  isShown.value =
    !isTyping &&
    shouldShowScrollHint(window.scrollY, window.innerHeight, document.documentElement.scrollHeight)
  isCovering.value = isShown.value && isOverControl()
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
  for (const name of DOCUMENT_EVENTS) document.addEventListener(name, schedule)
  // 화면 내용이 늦게 채워지거나 바뀌는 경우도 따라간다.
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(schedule)
    resizeObserver.observe(document.body)
  }
  mutationObserver = new MutationObserver(schedule)
  mutationObserver.observe(document.body, { childList: true, subtree: true })
  update()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', schedule)
  for (const name of DOCUMENT_EVENTS) document.removeEventListener(name, schedule)
  resizeObserver?.disconnect()
  mutationObserver?.disconnect()
  if (frame !== 0) cancelAnimationFrame(frame)
})
</script>

<template>
  <div
    ref="slotRef"
    :class="
      cn(
        'pointer-events-none fixed inset-x-0 bottom-4 z-sticky flex h-10 justify-center print:hidden',
        isRaised && 'max-md:bottom-20',
        isCovering && 'opacity-50',
      )
    "
  >
    <Transition name="rise">
      <button
        v-if="isShown"
        type="button"
        :class="
          cn(
            'flex size-10 items-center justify-center rounded-full border border-border bg-surface text-text-muted shadow-md transition-colors duration-fast ease-out-soft hover:bg-neutral-100',
            isCovering ? 'pointer-events-none' : 'pointer-events-auto',
          )
        "
        aria-label="아래로 내려보기"
        @click="scrollDown"
      >
        <span class="motion-safe:animate-scroll-hint"><BaseIcon name="chevron-down" /></span>
      </button>
    </Transition>
  </div>
</template>
