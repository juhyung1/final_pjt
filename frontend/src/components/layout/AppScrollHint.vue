<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { useToast } from '@/features/notification/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { cn } from '@/utils/cn'
import { scrollBehaviorValue } from '@/utils/motion'
import { nextStop, shouldShowScrollHint, TEXT_ENTRY_SELECTOR } from '@/utils/scrollHint'

// 아직 못 본 본문이 아래에 있는 동안, 화면 맨 아래 내용을 흐리게 하고 그 가운데에 튀는 화살표를 두어 "내려 보세요"를 알려 준다(12/22 QA).
// 스크롤 위치와 상관없이 남아 있다가 마지막 본문(#main 안)이 화면에 들어오면 사라지고(푸터·빈 여백만 남은 때), 다시 올리면 나타난다. 화살표를 누르면 한 화면 아래로 부드럽게 내려간다. 동작 줄이기 설정에서는 튀지 않는다(motion-safe).
// 화살표는 아래에 링크·버튼이 깔려도 언제나 눌린다. 흐린 띠는 클릭을 통과시키고, 글을 넣는 동안에는 둘 다 숨긴다.
// 층은 상단바보다 아래(z-sticky)라서 펼친 전체 메뉴·탭바·AI 도우미 창에 가려진다.
// 아래 가운데 토스트와 같은 자리라, 그 토스트가 떠 있는 동안에도 숨긴다.
// stops(위에서부터 차례인 구간 id, 화면에 없는 id 는 건너뛴다)를 주면 맨 위가 아니어도 다음 구간이 남아 있는 동안 계속 보이고, 누르면 go 로 그 구간을 알린다(첫 화면 /welcome).
const { stops = [] } = defineProps<{ stops?: string[] }>()
const emit = defineEmits<{ go: [id: string] }>()
let next: string | undefined
const route = useRoute()
const auth = useAuthStore()
// 모바일에서 하단 탭바나 폼의 제출 버튼 줄이 있는 화면(로그인한 회원의 일반 화면)은 그 위에 놓는다.
const isRaised = computed(
  () => auth.isLoggedIn && route.meta.layout !== 'auth' && route.meta.layout !== 'landing',
)

// 토스트는 로그인한 회원의 일반 화면에만 그려진다(isRaised 와 같은 조건).
const { toast } = useToast()
const hasBottomToast = computed(
  () => isRaised.value && toast.value !== null && toast.value.placement !== 'top-right',
)

const isShown = ref(false)
let frame = 0
let resizeObserver: ResizeObserver | undefined
let mutationObserver: MutationObserver | undefined
// 스크롤 없이도 글을 넣는 중인지, 본문 끝의 자리(화면 전환 움직임)가 바뀌는 때
const DOCUMENT_EVENTS = ['focusin', 'focusout', 'transitionend', 'animationend']

/** 마지막 본문의 아래끝(화면 위 기준). #main 의 아래 여백과, 늘어난 #main(로그인·가입)의 빈 자리는 본문이 아니다. */
function contentBottom(): number {
  const main = document.getElementById('main')
  if (!main) return document.documentElement.scrollHeight - window.scrollY
  let bottom = 0
  for (const child of main.children) {
    const box = child.getBoundingClientRect()
    if (box.height === 0) continue
    const { position } = getComputedStyle(child)
    if (position !== 'fixed' && position !== 'absolute') bottom = Math.max(bottom, box.bottom)
  }
  return bottom
}

/** 가려지지 않고 보이는 아래끝. 모바일 하단 탭바가 있으면 그 윗선이다. */
function visibleBottom(): number {
  const tabBar = document.querySelector('nav[aria-label="하단 탭"]')?.getBoundingClientRect()
  return tabBar && tabBar.height > 0 ? tabBar.top : window.innerHeight
}

function update() {
  frame = 0
  const isTyping = document.activeElement?.matches(TEXT_ENTRY_SELECTOR) === true
  if (stops.length) {
    const tops = stops.map((id) => document.getElementById(id)?.getBoundingClientRect().top ?? 0)
    next = stops[nextStop(tops, window.innerHeight)]
    isShown.value = !isTyping && next !== undefined
    return
  }
  const remaining = document.documentElement.scrollHeight - window.innerHeight - window.scrollY
  isShown.value = !isTyping && shouldShowScrollHint(contentBottom(), visibleBottom(), remaining)
}
function schedule() {
  if (frame === 0) frame = requestAnimationFrame(update)
}
function scrollDown() {
  if (next !== undefined) {
    emit('go', next)
    return
  }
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
  <Transition name="rise">
    <div
      v-if="isShown && !hasBottomToast"
      :class="
        cn(
          'pointer-events-none fixed inset-x-0 bottom-0 z-sticky flex h-18 items-center justify-center print:hidden',
          isRaised && 'max-md:bottom-16',
        )
      "
    >
      <!-- 위로 갈수록 옅어지는 흐림. 화면마다 바탕색이 달라 색 대신 내용을 흐린다 -->
      <div
        class="absolute inset-0 bg-surface/40 mask-t-from-50% backdrop-blur-xs"
        data-testid="scroll-hint-fade"
        aria-hidden="true"
      />
      <button
        type="button"
        class="pointer-events-auto relative flex size-10 items-center justify-center rounded-full border border-border bg-surface text-text-muted shadow-md transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
        aria-label="아래로 내려보기"
        @click="scrollDown"
      >
        <span class="motion-safe:animate-scroll-hint"><BaseIcon name="chevron-down" /></span>
      </button>
    </div>
  </Transition>
</template>
