<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'
import { useNotifications } from '../composables/useNotifications'
import { TOAST_SHOW_MS, useToast } from '../composables/useToast'
import NotificationAlertBody from './NotificationAlertBody.vue'

// Figma "토스트 / AI 작업 완료": 흰 바탕·모서리 14·shadow-toast, 아이콘 20 + 제목(15 굵게) + 보기(13, danger-600)
// 오른쪽 위(새 알림·도우미 답변)는 놓치지 않게 강조 테두리 카드로 그리고 카드 전체를 누를 수 있다(NotificationAlertBody).
const { toast, toastId, isPaused, hideToast, pauseToast, resumeToast } = useToast()
const { attention } = useNotifications()
const router = useRouter()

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

/** 오른쪽 위 카드는 어디를 눌러도 "보기"(또는 단 하나의 행동)와 같다. */
function openAlert() {
  if (!isTopRight.value) return
  if (toast.value?.to) openTarget()
  else if (toast.value?.action) runAction()
}

// 새 알림(top-right)은 상단바 바로 아래(챗봇과 겹치면 챗봇 머리말 아래) 오른쪽에서 옆으로 들어온다. 나머지는 왼쪽 아래에서 올라온다.
const isTopRight = computed(() => toast.value?.placement === 'top-right')
const containerClass = computed(() =>
  isTopRight.value
    ? 'top-[max(calc(var(--header-height)+0.75rem),var(--assistant-alert-top,0px))] right-4 left-4 justify-end md:left-auto md:right-8'
    : 'right-20 bottom-[calc(4rem+env(safe-area-inset-bottom)+1rem)] left-4 justify-start md:right-auto md:bottom-8 md:left-8',
)
</script>

<template>
  <!-- 왼쪽 아래: 오른쪽 아래의 AI 도우미 버튼과 겹치지 않는다. 모바일은 하단 탭바(h-16)와 안전 영역 위, 도우미 버튼 폭만큼 오른쪽을 비운다. -->
  <div :class="['pointer-events-none fixed z-toast flex', containerClass]">
    <Transition :name="isTopRight ? 'slide-in' : 'rise'">
      <!-- 바깥 상자는 낭독·멈춤을 맡고, 빛나는 테두리는 overflow-hidden 인 카드 밖에 둔다. -->
      <div
        v-if="toast"
        role="status"
        class="pointer-events-auto relative w-105 max-w-full"
        @mouseenter="pauseToast"
        @mouseleave="resumeToast"
        @focusin="pauseToast"
        @focusout="resumeToast"
      >
        <span
          v-if="isTopRight"
          :key="`glow-${attention.arrivalPulse}`"
          class="pointer-events-none absolute inset-0 animate-toast-glow rounded-dialog motion-reduce:animate-none"
          aria-hidden="true"
        />
        <div
          :class="
            cn(
              'relative flex gap-3.5 overflow-hidden rounded-dialog bg-surface py-3.5 pr-3 pl-4 shadow-toast',
              isTopRight
                ? 'cursor-pointer items-start border-2 border-danger-600 transition-colors duration-fast ease-out-soft hover:bg-danger-50'
                : 'items-center',
            )
          "
          @click="openAlert"
        >
          <NotificationAlertBody
            v-if="isTopRight"
            :key="`alert-${attention.arrivalPulse}`"
            :title="toast.title"
            :description="toast.description"
            :icon="toast.icon ?? 'bell'"
            :kind-label="toast.label"
            :action-label="toast.action?.label ?? (toast.to ? '보기' : undefined)"
            @run="openAlert"
          />
          <template v-else>
            <BaseIcon :name="toast.icon ?? 'ai-success'" class="text-text" />
            <div
              :class="['flex min-w-0 flex-1 flex-col gap-1', toast.to && 'cursor-pointer']"
              @click="toast.to && openTarget()"
            >
              <p class="text-body-md font-bold text-ink">{{ toast.title }}</p>
              <p v-if="toast.description" class="text-xs text-ink-soft">{{ toast.description }}</p>
            </div>
            <button
              v-if="toast.action"
              type="button"
              class="shrink-0 text-label font-semibold text-primary-600"
              @click="runAction"
            >
              {{ toast.action.label }}
            </button>
            <button
              v-if="toast.to"
              type="button"
              class="shrink-0 text-label font-semibold text-danger-600"
              @click="openTarget"
            >
              보기
            </button>
          </template>
          <BaseCloseButton label="알림 닫기" @click.stop="closeToast" />
          <!-- 남은 시간 막대: 길이만큼 천천히 줄어든다. 멈춘 동안은 같이 멈추고, 움직임 줄이기에서는 숨긴다. -->
          <span
            :key="toastId"
            :class="
              cn(
                'absolute inset-x-0 bottom-0 h-0.5 animate-timer-shrink motion-reduce:hidden',
                isTopRight ? 'bg-danger-600' : 'bg-primary-300',
              )
            "
            :style="{
              '--timer-ms': `${TOAST_SHOW_MS}ms`,
              animationPlayState: isPaused ? 'paused' : 'running',
            }"
            aria-hidden="true"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>
