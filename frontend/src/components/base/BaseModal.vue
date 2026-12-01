<script setup>
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

// v-model 로 열고 닫는다. Esc·배경 클릭으로 닫히고, 열릴 때 안쪽으로 포커스를 옮기며
// Tab 이 모달 밖으로 나가지 않게 한다(간이 포커스 트랩). 닫히면 원래 요소로 포커스를 돌려 준다.
const open = defineModel({ type: Boolean, default: false })

defineProps({
  title: { type: String, default: '' },
  closeOnBackdrop: { type: Boolean, default: true },
})

const titleId = useId()
const dialogRef = ref(null)
let lastFocused = null

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function close() {
  open.value = false
}

function onKeydown(e) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    close()
    return
  }
  if (e.key !== 'Tab' || !dialogRef.value) return
  const items = [...dialogRef.value.querySelectorAll(FOCUSABLE)]
  if (items.length === 0) {
    e.preventDefault()
    dialogRef.value.focus()
    return
  }
  const first = items[0]
  const last = items[items.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

watch(open, async (isOpen) => {
  if (isOpen) {
    lastFocused = document.activeElement
    document.body.style.overflow = 'hidden'
    await nextTick()
    const target = dialogRef.value?.querySelector(FOCUSABLE) ?? dialogRef.value
    target?.focus()
  } else {
    document.body.style.overflow = ''
    lastFocused?.focus?.()
    lastFocused = null
  }
})

onBeforeUnmount(() => {
  if (open.value) document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="modal-backdrop"
      @mousedown.self="closeOnBackdrop && close()"
      @keydown="onKeydown"
    >
      <div
        ref="dialogRef"
        class="modal"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        tabindex="-1"
      >
        <header v-if="title || $slots.header" class="modal__header">
          <slot name="header"
            ><h2 :id="titleId" class="modal__title">{{ title }}</h2></slot
          >
          <button type="button" class="modal__close" aria-label="닫기" @click="close">×</button>
        </header>
        <div class="modal__body"><slot /></div>
        <footer v-if="$slots.footer" class="modal__footer"><slot name="footer" /></footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background: var(--color-overlay);
}

.modal {
  width: 100%;
  max-width: 480px;
  max-height: 100%;
  overflow-y: auto;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.modal__title {
  font-size: var(--font-size-lg);
}

.modal__close {
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  font-size: var(--font-size-xl);
  line-height: 1;
  color: var(--color-text-muted);
}

.modal__close:hover {
  background: var(--color-neutral-100);
}

.modal__body {
  padding: var(--space-5);
}

.modal__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  padding: var(--space-4) var(--space-5);
  border-top: 1px solid var(--color-border);
}
</style>
