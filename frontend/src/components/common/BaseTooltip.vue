<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { isEscape } from '@/utils/keyboard'

// 글자 없는 아이콘 버튼에 붙이는 짧은 설명 말풍선. 버튼의 aria-label 은 그대로 두고, 눈으로 보는 사람에게 같은 뜻을 보여 준다.
// - 마우스는 300ms 머물면 뜨고(터치는 띄우지 않는다), 키보드 초점은 바로 뜬다. Esc·스크롤·누름으로 닫는다.
// - 말풍선은 body 에 position: fixed 로 그려 부모의 overflow 에 잘리지 않는다. 기본은 버튼 위, 자리가 없으면 아래로 뒤집힌다.
// - 슬롯의 첫 요소가 버튼이다. 슬롯 값 describedby 를 그 버튼의 aria-describedby 에 달면 열려 있는 동안 말풍선 글을 설명으로 읽는다.
interface Props {
  text: string
}

const { text } = defineProps<Props>()

const HOVER_DELAY_MS = 300
const GAP_PX = 8
const EDGE_PX = 8
// 한 줄 말풍선(높이 약 32) + 간격이 위쪽에 들어가는지 가늠하는 값. 못 들어가면 아래에 둔다.
const FLIP_THRESHOLD_PX = 48

const id = useId()
const root = ref<HTMLElement | null>(null)
const tip = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const style = ref<{ top: string; left: string; transform: string }>({
  top: '0px',
  left: '0px',
  transform: '',
})
let timer: ReturnType<typeof setTimeout> | undefined

function anchor(): HTMLElement | null {
  // BaseButton 처럼 display: contents 상자에 싸인 버튼은 첫 요소의 크기가 0 이라 그 안의 버튼을 찾는다.
  const el = root.value?.querySelector('button, a') ?? root.value?.firstElementChild
  return el instanceof HTMLElement ? el : null
}

async function place() {
  const el = anchor()
  if (!el) return
  const rect = el.getBoundingClientRect()
  const below = rect.top < FLIP_THRESHOLD_PX
  const centerX = rect.left + rect.width / 2
  style.value = {
    top: `${below ? rect.bottom + GAP_PX : rect.top - GAP_PX}px`,
    left: `${centerX}px`,
    transform: below ? 'translateX(-50%)' : 'translate(-50%, -100%)',
  }
  await nextTick()
  // 화면 가장자리에서 잘리면 가로로만 밀어 넣는다.
  const box = tip.value?.getBoundingClientRect()
  if (!box) return
  const overflowLeft = EDGE_PX - box.left
  const overflowRight = box.right - (window.innerWidth - EDGE_PX)
  if (overflowLeft > 0) style.value = { ...style.value, left: `${centerX + overflowLeft}px` }
  else if (overflowRight > 0) style.value = { ...style.value, left: `${centerX - overflowRight}px` }
}

function close() {
  clearTimeout(timer)
  timer = undefined
  if (!isOpen.value) return
  isOpen.value = false
  window.removeEventListener('scroll', close, true)
  window.removeEventListener('resize', close)
}

async function open() {
  clearTimeout(timer)
  timer = undefined
  if (isOpen.value) return
  isOpen.value = true
  window.addEventListener('scroll', close, true)
  window.addEventListener('resize', close)
  await nextTick()
  await place()
}

function onPointerEnter(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  clearTimeout(timer)
  timer = setTimeout(() => void open(), HOVER_DELAY_MS)
}

function onFocusIn(event: FocusEvent) {
  // 마우스로 눌러서 생긴 초점에는 띄우지 않는다(키보드 초점만).
  if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) void open()
}

function onKeydown(event: KeyboardEvent) {
  if (!isEscape(event) || !isOpen.value) return
  // 열린 말풍선만 닫고, 바깥 모달까지 같이 닫히지 않게 막는다.
  event.stopPropagation()
  close()
}

onBeforeUnmount(close)
</script>

<template>
  <span
    ref="root"
    class="contents"
    @pointerenter="onPointerEnter"
    @pointerleave="close"
    @pointerdown="close"
    @focusin="onFocusIn"
    @focusout="close"
    @keydown="onKeydown"
  >
    <slot :describedby="isOpen ? id : undefined" />
    <Teleport to="body">
      <Transition name="fade-fast">
        <span
          v-if="isOpen"
          :id="id"
          ref="tip"
          role="tooltip"
          class="pointer-events-none fixed z-toast max-w-60 rounded-md bg-ink px-2 py-1 text-xs whitespace-nowrap text-text-inverse"
          :style="style"
        >
          {{ text }}
        </span>
      </Transition>
    </Teleport>
  </span>
</template>
