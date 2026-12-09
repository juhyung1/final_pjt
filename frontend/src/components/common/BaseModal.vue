<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import BaseCloseButton from './BaseCloseButton.vue'
import { useModalFocus } from '@/composables/useModalFocus'
import { cn } from '@/utils/cn'

// v-model 로 열고 닫는다. Esc·배경 클릭으로 닫히고, 열릴 때 안쪽으로 포커스를 옮기며
// Tab 이 모달 밖으로 나가지 않게 한다(useModalFocus). 닫히면 원래 요소로 포커스를 돌려 준다.
// Figma 모달: size="md" 는 1분 체크인 모달(너비 560, 모서리 16, shadow-modal),
// size="card" 는 "온보딩 / 안내 카드", size="dialog" 는 중단 사유 같은 입력 모달(380), size="sm" 는 "모달 / 삭제 확인"(너비 420, 안쪽 여백 24, 간격 12, shadow-confirm, 제목 Jalnan Gothic 20px).
interface Props {
  title?: string
  closeOnBackdrop?: boolean
  size?: 'sm' | 'md' | 'card' | 'dialog' | 'form' | 'wide'
  subtitle?: string // 제목 아래 흐린 한 줄(관심 공고 저장 창의 공고 이름)
  labelledBy?: string // title 대신 header 슬롯으로 제목을 그릴 때 그 제목 요소의 id
}

const {
  title = '',
  closeOnBackdrop = true,
  size = 'md',
  subtitle = '',
  labelledBy = undefined,
} = defineProps<Props>()
const open = defineModel<boolean>({ default: false })

const titleId = useId()
const dialogRef = ref<HTMLElement | null>(null)

function close() {
  open.value = false
}

const { onKeydown } = useModalFocus(open, dialogRef, close)

// sm: 삭제 확인(너비 420), md: 1분 체크인(560), card: 온보딩 안내 카드(520, 테두리 1px, 모서리 12, 가운데 정렬)
const SIZE_CLASSES = {
  sm: 'max-w-105 gap-3 p-6 shadow-confirm',
  md: 'max-w-140 gap-4.5 p-7 shadow-modal',
  card: 'max-w-130 items-center gap-6 rounded-lg border border-border p-8',
  // 중단 사유처럼 입력칸이 들어가는 작은 모달(너비 380, 안쪽 여백 24, 간격 14, 모서리 14, shadow-dialog, 제목 18px)
  dialog: 'max-w-95 gap-3.5 rounded-dialog border border-line p-6 shadow-dialog',
  // 입력 칸이 여럿인 모달(관심 공고 저장·면접 일정): 너비 480, 안쪽 여백 24, 간격 16
  form: 'max-w-120 gap-4 p-6 shadow-modal',
  // 입력 칸이 4열로 놓이는 운영 모달(A-01 공고 등록): 너비 720, 안쪽 여백 24, 간격 16
  wide: 'max-w-180 gap-4 p-6 shadow-modal',
} as const

const dialogClass = computed(() =>
  cn(
    'flex max-h-full w-full flex-col overflow-y-auto rounded-modal bg-surface',
    SIZE_CLASSES[size],
  ),
)
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="open"
        :class="
          cn(
            'fixed inset-0 z-modal flex justify-center bg-scrim p-4',
            size === 'card' ? 'items-start pt-37.5' : 'items-center',
          )
        "
        @mousedown.self="closeOnBackdrop && close()"
        @keydown="onKeydown"
      >
        <div
          ref="dialogRef"
          :class="dialogClass"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title ? titleId : labelledBy"
          tabindex="-1"
        >
          <header v-if="title || $slots.header" class="flex items-center justify-between gap-3">
            <slot name="header">
              <div class="flex min-w-0 flex-col gap-1">
                <h2
                  :id="titleId"
                  :class="
                    cn(
                      'font-heading text-neutral-900',
                      size === 'dialog' ? 'text-lg' : 'text-title-lg',
                    )
                  "
                >
                  {{ title }}
                </h2>
                <p v-if="subtitle" class="text-label break-words text-text-muted">{{ subtitle }}</p>
              </div>
            </slot>
            <BaseCloseButton @click="close" />
          </header>
          <slot />
          <footer v-if="$slots.footer" class="flex justify-between gap-2">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
