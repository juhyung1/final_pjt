<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import BaseCloseButton from './BaseCloseButton.vue'
import BaseDiscardPrompt from './BaseDiscardPrompt.vue'
import { focusableItems, initialFocusTarget, useModalFocus } from '@/composables/useModalFocus'
import { cn } from '@/utils/cn'

// v-model 로 열고 닫는다. Esc·배경 클릭으로 닫히고(×와 같다), 열릴 때 안쪽으로 포커스를 옮기며
// Tab 이 모달 밖으로 나가지 않게 한다(useModalFocus). 닫히면 원래 요소로 포커스를 돌려 준다.
// Figma 모달: size="md" 는 1분 체크아웃 모달(너비 560, 모서리 16, shadow-modal),
// size="card" 는 "온보딩 / 안내 카드", size="dialog" 는 중단 사유 같은 입력 모달(380), size="sm" 는 "모달 / 삭제 확인"(너비 420, 안쪽 여백 24, 간격 12, shadow-confirm, 제목 Jalnan Gothic 20px).
// 열린 뒤 안에서 입력(input 이벤트)이 있었으면 ×·배경 클릭·Esc 로 닫기 전에 "작성 중인 내용이 사라져요"를 묻는다(BaseDiscardPrompt).
// 저장·취소 버튼처럼 부모가 v-model 을 직접 false 로 바꾸는 닫기는 묻지 않는다. 확인창처럼 물을 필요가 없으면 guardDiscard=false.
// 배경 mousedown 은 기본 동작(초점 옮기기)을 막는다. 막지 않으면 묻는 칸이 "닫기"에 준 초점이 곧바로 body 로 빠져, Esc·Enter·Tab 이 모달에 닿지 않는다.
interface Props {
  title?: string
  guardDiscard?: boolean
  busy?: boolean // 저장 중처럼 닫으면 안 되는 동안 true. ×·배경·Esc 가 닫지도 묻지도 않는다
  size?: 'sm' | 'md' | 'card' | 'dialog' | 'form' | 'wide'
  subtitle?: string // 제목 아래 흐린 한 줄(관심 공고 저장 창의 공고 이름)
  labelledBy?: string // title 대신 header 슬롯으로 제목을 그릴 때 그 제목 요소의 id
}

const {
  title = '',
  busy = false,
  guardDiscard = true,
  size = 'md',
  subtitle = '',
  labelledBy = undefined,
} = defineProps<Props>()
const open = defineModel<boolean>({ default: false })

const titleId = useId()
const dialogRef = ref<HTMLElement | null>(null)

const isTouched = ref(false)
const isAskingDiscard = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  isTouched.value = false
  isAskingDiscard.value = false
})

function close() {
  isAskingDiscard.value = false
  open.value = false
}

// 묻기 직전에 초점이 있던 모달 안 요소. "계속 작성"으로 돌아갈 때 그 칸으로 초점을 돌려 준다.
let focusBeforeAsking: HTMLElement | null = null

/** 사용자가 닫으려 할 때(×·배경·Esc). 입력한 내용이 있으면 먼저 묻고, 묻는 중의 Esc 는 내용으로 돌아간다. */
function requestClose() {
  if (busy) return
  if (isAskingDiscard.value) keepEditing()
  else if (guardDiscard && isTouched.value) {
    const active = document.activeElement
    focusBeforeAsking =
      active instanceof HTMLElement && dialogRef.value?.contains(active) ? active : null
    isAskingDiscard.value = true
  } else close()
}

/**
 * 묻는 칸을 닫고 내용으로 돌아간다. 숨겼던 내용이 다시 보인 뒤(nextTick) 묻기 전의 칸으로, 그 칸이 없으면 처음 초점 자리로 초점을 준다.
 * 모달 틀에 초점을 두면 바로 Shift+Tab 할 때 초점이 모달 밖으로 나갔다(Codex 리뷰 #753).
 */
async function keepEditing() {
  isAskingDiscard.value = false
  await nextTick()
  const dialog = dialogRef.value
  if (!dialog) return
  const previous = focusBeforeAsking
  focusBeforeAsking = null
  const target =
    previous && focusableItems(dialog).includes(previous) ? previous : initialFocusTarget(dialog)
  target.focus()
}

const { onKeydown } = useModalFocus(open, dialogRef, requestClose)

// 부모가 둔 닫기 버튼("나중에 하기")도 쓰던 내용을 묻고 닫게 할 때 부른다
defineExpose({ requestClose })

// sm: 삭제 확인(너비 420), md: 1분 체크아웃(560), card: 온보딩 안내 카드(520, 테두리 1px, 모서리 12, 가운데 정렬)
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
        @mousedown.self.prevent="requestClose"
        @keydown="onKeydown"
      >
        <div
          ref="dialogRef"
          :class="dialogClass"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title ? titleId : labelledBy"
          tabindex="-1"
          @input="isTouched = true"
        >
          <BaseDiscardPrompt v-if="isAskingDiscard" @discard="close" @keep="keepEditing" />
          <!-- 묻는 동안 원래 내용은 숨긴 채 남는다. inert 로 초점·Tab 대상에서도 뺀다(useModalFocus.focusableItems). -->
          <div v-show="!isAskingDiscard" class="contents" :inert="isAskingDiscard">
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
                  <p v-if="subtitle" class="text-label break-words text-text-muted">
                    {{ subtitle }}
                  </p>
                </div>
              </slot>
              <BaseCloseButton data-modal-close @click="requestClose" />
            </header>
            <slot />
            <footer v-if="$slots.footer" class="flex justify-between gap-2">
              <slot name="footer" />
            </footer>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
