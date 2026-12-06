<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import BaseCloseButton from './BaseCloseButton.vue'
import { useModalFocus } from '@/composables/useModalFocus'
import { cn } from '@/utils/cn'

// v-model 로 열고 닫는다. Esc·배경 클릭으로 닫히고, 열릴 때 안쪽으로 포커스를 옮기며
// Tab 이 모달 밖으로 나가지 않게 한다(useModalFocus). 닫히면 원래 요소로 포커스를 돌려 준다.
// Figma 모달: size="md" 는 1분 체크인 모달(너비 560, 모서리 16, shadow-modal),
// size="sm" 는 "모달 / 삭제 확인"(너비 420, 안쪽 여백 24, 간격 12, shadow-confirm, 제목 Jalnan 2 20px).
interface Props {
  title?: string
  closeOnBackdrop?: boolean
  size?: 'sm' | 'md'
}

const { title = '', closeOnBackdrop = true, size = 'md' } = defineProps<Props>()
const open = defineModel<boolean>({ default: false })

const titleId = useId()
const dialogRef = ref<HTMLElement | null>(null)

function close() {
  open.value = false
}

const { onKeydown } = useModalFocus(open, dialogRef, close)

const dialogClass = computed(() =>
  cn(
    'flex max-h-full w-full flex-col overflow-y-auto rounded-modal bg-surface',
    size === 'sm' ? 'max-w-105 gap-3 p-6 shadow-confirm' : 'max-w-140 gap-4.5 p-7 shadow-modal',
  ),
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-modal flex items-center justify-center bg-scrim p-4"
      @mousedown.self="closeOnBackdrop && close()"
      @keydown="onKeydown"
    >
      <div
        ref="dialogRef"
        :class="dialogClass"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        tabindex="-1"
      >
        <header v-if="title || $slots.header" class="flex items-center justify-between gap-3">
          <slot name="header">
            <h2 :id="titleId" class="font-heading text-title-lg text-neutral-900">{{ title }}</h2>
          </slot>
          <BaseCloseButton @click="close" />
        </header>
        <slot />
        <footer v-if="$slots.footer" class="flex justify-between gap-2">
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>
