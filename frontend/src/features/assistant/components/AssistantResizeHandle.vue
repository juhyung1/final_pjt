<script setup lang="ts">
import { useAssistantSize } from '../composables/useAssistantSize'

// 패널 왼쪽 위 모서리의 크기 조절 손잡이. 끌거나(마우스·펜) 방향키로 바꾸고, 두 번 누르면 처음 크기로 돌아간다.
// 모바일은 패널이 화면 폭을 다 써서 보이지 않는다. mousedown 을 막아 끄는 동안 글자가 선택되거나 입력칸 초점이 풀리지 않게 한다.
const { startDrag, moveDrag, endDrag, resizeByKey, resetSize } = useAssistantSize()
</script>

<template>
  <button
    type="button"
    class="group absolute top-0 left-0 hidden size-6 cursor-nwse-resize touch-none rounded-tl-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus md:block"
    aria-label="AI 도우미 크기 조절 (끌거나 방향키)"
    title="끌어서 크기 조절 · 두 번 누르면 처음 크기"
    @mousedown.prevent
    @pointerdown="startDrag"
    @pointermove="moveDrag"
    @pointerup="endDrag"
    @pointercancel="endDrag"
    @dblclick="resetSize"
    @keydown="resizeByKey"
  >
    <span
      class="absolute top-1.5 left-1.5 size-2 rounded-tl-sm border-t-2 border-l-2 border-border-strong transition-colors duration-fast ease-out-soft group-hover:border-primary-600 group-focus-visible:border-primary-600"
      aria-hidden="true"
    />
  </button>
</template>
