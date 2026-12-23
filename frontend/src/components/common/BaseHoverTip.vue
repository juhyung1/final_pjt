<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { isEscape } from '@/utils/keyboard'
import { tipPosition } from '@/utils/tipPosition'

// 잔디·막대처럼 칸이 많은 그림의 정보 말풍선. 안쪽 칸에 data-tip="글"만 달면 말풍선 하나를 나눠 쓴다(칸마다 BaseTooltip 을 두지 않는다).
// 마우스를 올리면 바로 뜨고(터치는 띄우지 않는다), 키보드 초점에도 뜬다. Esc·스크롤로 닫는다. 줄바꿈(\n)은 그대로 보인다.
const text = ref('')
const style = ref({ top: '0px', left: '0px' })
const tip = useTemplateRef<HTMLElement>('tip')
let current: Element | null = null

function close() {
  if (!current) return
  current = null
  text.value = ''
  window.removeEventListener('scroll', close, true)
  window.removeEventListener('resize', close)
}

async function openAt(target: EventTarget | null) {
  const cell = target instanceof Element ? target.closest('[data-tip]') : null
  if (cell === current) return
  close()
  if (!cell) return
  current = cell
  text.value = cell.getAttribute('data-tip') ?? ''
  window.addEventListener('scroll', close, true)
  window.addEventListener('resize', close)
  await nextTick()
  if (current !== cell || !tip.value) return
  const { offsetWidth: width, offsetHeight: height } = tip.value
  const { top, left } = tipPosition(
    cell.getBoundingClientRect(),
    { width, height },
    document.documentElement.clientWidth,
  )
  style.value = { top: `${top}px`, left: `${left}px` }
}

function onPointerOver(event: PointerEvent) {
  if (event.pointerType === 'mouse') void openAt(event.target)
}
function onFocusIn(event: FocusEvent) {
  // 마우스로 눌러서 생긴 초점에는 띄우지 않는다(키보드 초점만)
  if (event.target instanceof Element && event.target.matches(':focus-visible'))
    void openAt(event.target)
}
function onKeydown(event: KeyboardEvent) {
  if (!isEscape(event) || !current) return
  event.stopPropagation()
  close()
}
onBeforeUnmount(close)
</script>

<template>
  <div
    @pointerover="onPointerOver"
    @pointerleave="close"
    @focusin="onFocusIn"
    @focusout="close"
    @keydown="onKeydown"
  >
    <slot />
    <Teleport to="body">
      <span
        v-if="text"
        ref="tip"
        role="tooltip"
        class="pointer-events-none fixed z-toast max-w-60 rounded-md bg-ink px-2.5 py-1.5 text-xs leading-normal wrap-anywhere whitespace-pre-line text-text-inverse"
        :style="style"
        >{{ text }}</span
      >
    </Teleport>
  </div>
</template>
