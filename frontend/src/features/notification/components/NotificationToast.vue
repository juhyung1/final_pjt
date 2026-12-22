<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import { useToast } from '../composables/useToast'

// 모든 토스트의 하나뿐인 모양: 어두운 알약(ink 바탕, 흰 글자 14, 파란 링크·버튼)과 닫기.
// 새 알림·도우미 답변(top-right)은 상단바 아래에서 본문 오른쪽 끝에 맞춰 옆으로 들어오고, 나머지는 화면 아래 가운데에서 올라온다.
const { toast, hideToast, pauseToast, resumeToast } = useToast()
const router = useRouter()

// 파란 글자 링크·버튼. 어두운 바탕이라 초점 테두리도 밝은 파랑이다.
const LINK =
  'font-bold whitespace-nowrap text-primary-300 no-underline focus-visible:outline-primary-300!'
const UNDO =
  'font-bold whitespace-nowrap text-white underline underline-offset-4 focus-visible:outline-primary-300!'

// 사라지는 움직임이 제자리에서 끝나게 마지막 토스트의 자리를 기억한다.
const isTopRight = ref(toast.value?.placement === 'top-right')
watch(toast, (next) => {
  if (next) isTopRight.value = next.placement === 'top-right'
})
/** 오른쪽 위 알림은 어디를 눌러도 "보기"(또는 단 하나의 행동)와 같다. 갈 곳이 있는 안내도 눌러서 갈 수 있다. */
const isClickable = computed(() =>
  Boolean(toast.value?.to || (isTopRight.value && toast.value?.action)),
)
const kindLabel = computed(() => toast.value?.label ?? (isTopRight.value ? '새 알림' : undefined))

function runAction() {
  const action = toast.value?.action
  hideToast()
  action?.onClick()
}

function openTarget() {
  const to = toast.value?.to
  const onOpen = toast.value?.onOpen
  hideToast()
  onOpen?.()
  if (to) void router.push(to)
}

function closeToast() {
  const onDismiss = toast.value?.onDismiss
  hideToast()
  onDismiss?.()
}

function openCard() {
  if (!isClickable.value) return
  if (toast.value?.to) openTarget()
  else runAction()
}
</script>

<template>
  <!-- 오른쪽 위: 챗봇이 열려 있으면 그 머리말 아래로 내려간다. 아래 가운데: 모바일은 하단 탭바(h-16)와 안전 영역 위, AI 도우미 버튼 폭만큼 오른쪽을 비운다. -->
  <div
    :class="[
      'pointer-events-none fixed z-toast',
      isTopRight
        ? 'inset-x-0 top-[max(calc(var(--header-height)+0.75rem),var(--assistant-alert-top,0px))]'
        : 'right-20 bottom-[calc(4rem+env(safe-area-inset-bottom)+1rem)] left-4 md:inset-x-4 md:bottom-10',
    ]"
  >
    <!-- container(base.css)는 본문과 같은 너비·여백이라 오른쪽 끝이 본문 끝과 맞는다. -->
    <div :class="['flex', isTopRight ? 'container justify-end' : 'justify-center']">
      <Transition :name="isTopRight ? 'slide-in' : 'rise'">
        <div
          v-if="toast"
          role="status"
          :class="[
            'pointer-events-auto flex max-w-120 items-center gap-2 rounded-dialog bg-ink py-2 pr-2 pl-5 text-sm text-white shadow-toast',
            isClickable && 'cursor-pointer',
          ]"
          @mouseenter="pauseToast"
          @mouseleave="resumeToast"
          @focusin="pauseToast"
          @focusout="resumeToast"
          @click="openCard"
        >
          <!-- 좁으면 링크·버튼이 글 아랫줄로 내려간다. -->
          <div class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
            <div class="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
              <span v-if="kindLabel" class="text-xs text-white/70">{{ kindLabel }}</span>
              <span>{{ toast.title }}</span>
              <span v-if="toast.description" class="text-xs text-white/80">
                {{ toast.description }}
                <RouterLink
                  v-if="toast.descriptionLink"
                  :class="LINK"
                  :to="toast.descriptionLink.to"
                  @click.stop="hideToast"
                >
                  {{ toast.descriptionLink.label }}
                </RouterLink>
              </span>
            </div>
            <button
              v-if="toast.action"
              type="button"
              :class="toast.action.isUndo ? UNDO : LINK"
              @click.stop="runAction"
            >
              {{ toast.action.label }}
            </button>
            <button v-if="toast.to" type="button" :class="LINK" @click.stop="openTarget">
              보기
            </button>
            <RouterLink v-if="toast.link" :class="LINK" :to="toast.link.to" @click.stop="hideToast">
              {{ toast.link.label }}
            </RouterLink>
          </div>
          <!-- 글이 두 줄 이상이어도 × 는 오른쪽 위에 둔다(닫기 버튼의 뿌리는 말풍선이라 바깥에서 맞춘다). -->
          <div class="flex self-start">
            <BaseCloseButton
              :label="toast.closeLabel ?? '알림 닫기'"
              class="focus-visible:outline-primary-300!"
              is-on-dark
              @click.stop="closeToast"
            />
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>
