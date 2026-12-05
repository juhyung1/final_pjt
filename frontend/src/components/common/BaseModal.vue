<script setup lang="ts">
import { ref, useId } from 'vue'
import closeIcon from '@/assets/icons/close.svg'
import { useModalFocus } from '@/composables/useModalFocus'

// v-model 로 열고 닫는다. Esc·배경 클릭으로 닫히고, 열릴 때 안쪽으로 포커스를 옮기며
// Tab 이 모달 밖으로 나가지 않게 한다(useModalFocus). 닫히면 원래 요소로 포커스를 돌려 준다.
interface Props {
  title?: string
  closeOnBackdrop?: boolean
}

const { title = '', closeOnBackdrop = true } = defineProps<Props>()
const open = defineModel<boolean>({ default: false })

const titleId = useId()
const dialogRef = ref<HTMLElement | null>(null)

function close() {
  open.value = false
}

const { onKeydown } = useModalFocus(open, dialogRef, close)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-modal flex items-center justify-center bg-overlay p-4"
      @mousedown.self="closeOnBackdrop && close()"
      @keydown="onKeydown"
    >
      <div
        ref="dialogRef"
        class="flex max-h-full w-full max-w-140 flex-col gap-4.5 overflow-y-auto rounded-modal bg-white p-7 shadow-modal"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        tabindex="-1"
      >
        <header v-if="title || $slots.header" class="flex items-center justify-between gap-3">
          <slot name="header">
            <h2 :id="titleId" class="text-title-md font-bold text-ink">{{ title }}</h2>
          </slot>
          <button
            type="button"
            class="flex size-8 shrink-0 items-center justify-center rounded-control hover:bg-surface-soft"
            aria-label="닫기"
            @click="close"
          >
            <img :src="closeIcon" alt="" class="size-4" />
          </button>
        </header>
        <slot />
        <footer v-if="$slots.footer" class="flex justify-between gap-2">
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>
