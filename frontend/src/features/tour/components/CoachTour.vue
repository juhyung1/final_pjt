<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import BaseTooltip from '@/components/common/BaseTooltip.vue'
import { useScrollHide } from '@/composables/useScrollHide'
import { cn } from '@/utils/cn'
import { isEscape } from '@/utils/keyboard'
import { computeTooltipPosition, stepLabel, tooltipWidth, type Rect } from '../tourLogic'
import { findVisible, useCoachTour } from '../composables/useCoachTour'

// 코치마크 둘러보기. 모달이 아니라서 뒤 화면은 그대로 눌러 쓸 수 있고(aria-modal="false"),
// 안내할 요소만 밝게 두르고 그 옆에 말풍선을 붙인다. 층은 헤더(100)보다 위, 모달(1000)·토스트(1100)보다 아래다.
const {
  active,
  inMenu,
  hasTour,
  current,
  index,
  total,
  isFirst,
  isLast,
  next,
  prev,
  skip,
  replay,
} = useCoachTour()

// 도움말 버튼은 "?"만 있는 44px 동그라미다. 모바일에서는 내려 읽는 동안 숨긴다(글을 가리지 않게).
const isScrollHidden = useScrollHide()

const PAD = 6
const tip = ref<HTMLElement | null>(null)
const helpButton = ref<HTMLButtonElement | null>(null)
const spot = ref<Rect | null>(null)
const pos = ref({ top: 0, left: 0 })
const width = ref(320)
let returnFocus: HTMLElement | null = null
let frame = 0

// 화면 내용이 늦게 채워져 세로 스크롤바가 생기면 가운데 메뉴가 옆으로 밀린다. 그때도 대상을 따라간다.
const resizeObserver =
  typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => schedule())

function target(): HTMLElement | null {
  return current.value ? findVisible(current.value.selector) : null
}

/**
 * 좁은 화면의 전체 메뉴는 화면보다 길 수 있다. 문서는 그대로 두고 메뉴 안에서만 대상을 맨 위로 올린다
 * (말풍선은 그 아래에 놓인다).
 */
function revealInMenu(el: HTMLElement) {
  const menu = el.closest<HTMLElement>('#gnb')
  if (!menu) return
  menu.scrollTop += el.getBoundingClientRect().top - menu.getBoundingClientRect().top - PAD - 2
}

function measure() {
  const el = target()
  if (!el) return
  const r = el.getBoundingClientRect()
  spot.value = {
    top: r.top - PAD,
    left: r.left - PAD,
    width: r.width + PAD * 2,
    height: r.height + PAD * 2,
  }
  const vw = document.documentElement.clientWidth
  width.value = tooltipWidth(vw)
  const box = tip.value?.getBoundingClientRect()
  pos.value = computeTooltipPosition(
    spot.value,
    { width: width.value, height: box?.height ?? 160 },
    { width: vw, height: window.innerHeight },
  )
}

function schedule() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(measure)
}

/** 창 크기가 바뀌면 전체 메뉴의 보이는 높이도 바뀌어 대상이 밖으로 나갈 수 있다. 다시 올린 뒤 잰다. */
function onResize() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const el = target()
    if (el) revealInMenu(el)
    measure()
  })
}

/** 펼쳐 둔 전체 메뉴로 포커스가 옮겨 가도 Esc 로 끝낸다(직접 연 메뉴와 같게). 말풍선 안의 Esc 는 onKeydown 이 먼저 처리한다. */
function onDocumentKeydown(event: KeyboardEvent) {
  if (inMenu.value && isEscape(event) && !event.defaultPrevented) skip()
}

async function show() {
  await nextTick() // 좁은 화면이면 전체 메뉴가 그려진 뒤에 잰다
  const el = target()
  if (!el) return
  revealInMenu(el)
  measure()
  // measure() 가 spot 을 정해야 말풍선이 그려진다. DOM 이 갱신된 뒤에 포커스를 옮긴다.
  await nextTick()
  tip.value?.focus({ preventScroll: true })
  // 전체 메뉴가 펼쳐지는 전환이 끝난 뒤 위치를 다시 잰다.
  window.setTimeout(schedule, 350)
}

async function begin() {
  returnFocus ??= document.activeElement instanceof HTMLElement ? document.activeElement : null
  window.addEventListener('scroll', schedule, true)
  window.addEventListener('resize', onResize)
  document.addEventListener('keydown', onDocumentKeydown)
  resizeObserver?.observe(document.body)
  await show()
}

watch(
  () => [active.value, current.value?.selector, inMenu.value] as const,
  async ([on]) => {
    if (on) await begin()
    else stop()
  },
  { flush: 'post' },
)

// 둘러보기가 이 컴포넌트보다 먼저 열려 있을 수 있다(예: /welcome → /jobs 로 이동). 마운트 때 한 번 더 확인한다.
onMounted(() => {
  if (active.value) void begin()
})

async function stop() {
  window.removeEventListener('scroll', schedule, true)
  window.removeEventListener('resize', onResize)
  document.removeEventListener('keydown', onDocumentKeydown)
  resizeObserver?.disconnect()
  cancelAnimationFrame(frame)
  spot.value = null
  const back = helpButton.value ?? returnFocus
  returnFocus = null
  // 단계를 따라 내려가며 숨은 버튼에는 포커스가 가지 않는다. 먼저 다시 보이게 한다.
  isScrollHidden.value = false
  await nextTick()
  if (back && document.contains(back)) back.focus({ preventScroll: true })
}
onBeforeUnmount(stop)

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    skip()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    next()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    prev()
  }
}

const label = computed(() => stepLabel(index.value, total.value))
const spotStyle = computed(() =>
  spot.value
    ? {
        top: `${spot.value.top}px`,
        left: `${spot.value.left}px`,
        width: `${spot.value.width}px`,
        height: `${spot.value.height}px`,
      }
    : undefined,
)
</script>

<template>
  <BaseTooltip v-if="hasTour && !active" v-slot="{ describedby }" text="온보딩 다시 보기">
    <button
      ref="helpButton"
      type="button"
      :class="
        cn(
          'fixed bottom-20 left-4 z-header flex size-11 items-center justify-center rounded-full border border-border bg-surface text-base font-semibold text-primary-600 shadow-md transition duration-fast ease-out-soft hover:bg-primary-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 md:bottom-6 md:left-8 print:hidden',
          isScrollHidden && 'max-md:invisible max-md:opacity-0',
        )
      "
      aria-label="이 화면 도움말 보기"
      :aria-describedby="describedby"
      @click="replay"
    >
      <span aria-hidden="true">?</span>
    </button>
  </BaseTooltip>

  <Teleport to="body">
    <template v-if="active && current && spot">
      <!-- 밝게 두르는 틀: 바깥은 어둡게, 안은 그대로. 클릭은 뒤 화면으로 통과시킨다. -->
      <div
        aria-hidden="true"
        data-testid="tour-spot"
        :class="
          cn(
            'pointer-events-none fixed rounded-lg shadow-[0_0_0_9999px_rgba(15,23,42,0.45)] outline-2 outline-offset-0 outline-primary-300',
            'motion-safe:transition-[top,left,width,height] motion-safe:duration-base',
          )
        "
        :style="{ ...spotStyle, zIndex: 900 }"
      />
      <div
        ref="tip"
        role="dialog"
        aria-modal="false"
        aria-labelledby="coach-tour-title"
        aria-describedby="coach-tour-body"
        tabindex="-1"
        class="fixed flex flex-col gap-3 rounded-dialog border border-line bg-surface p-4 text-text shadow-lg focus:outline-none"
        :style="{ top: `${pos.top}px`, left: `${pos.left}px`, width: `${width}px`, zIndex: 901 }"
        @keydown="onKeydown"
      >
        <div class="flex items-center justify-between gap-2 text-xs">
          <p class="font-bold text-primary-600" aria-live="polite">
            <span class="sr-only">둘러보기 </span>{{ label }}
          </p>
          <!-- 키보드가 없는 기기(손가락으로 누르는 화면)에서는 쓸 수 없는 안내라 숨긴다 -->
          <p class="text-text-muted pointer-coarse:hidden">
            <span class="sr-only">왼쪽·오른쪽 화살표</span><span aria-hidden="true">← →</span> 키로
            이동
          </p>
        </div>
        <h2 id="coach-tour-title" class="font-heading text-md text-ink">{{ current.title }}</h2>
        <p id="coach-tour-body" class="text-sm text-ink-soft">{{ current.body }}</p>
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="rounded-md px-2 py-1 text-sm text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-primary-600"
            @click="skip"
          >
            건너뛰기
          </button>
          <div class="flex gap-2">
            <button
              v-if="!isFirst"
              type="button"
              class="h-9 rounded-md border border-border-strong px-3 text-sm font-semibold hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-primary-600"
              @click="prev"
            >
              이전
            </button>
            <button
              type="button"
              class="h-9 rounded-md bg-primary-600 px-3 text-sm font-semibold text-text-inverse hover:bg-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              @click="next"
            >
              {{ isLast ? '완료' : '다음' }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </Teleport>
</template>
