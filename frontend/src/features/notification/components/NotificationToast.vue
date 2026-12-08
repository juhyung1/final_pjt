<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'
import { TOAST_SHOW_MS, useToast } from '../composables/useToast'

// Figma "토스트 / AI 작업 완료": 흰 바탕·모서리 14·shadow-toast, 아이콘 20 + 제목(15 굵게) + 보기(13, danger-600)
const { toast, toastId, isPaused, hideToast, pauseToast, resumeToast } = useToast()
const router = useRouter()

function runAction() {
  const action = toast.value?.action
  hideToast()
  action?.onClick()
}

function openTarget() {
  const to = toast.value?.to
  hideToast()
  if (to) void router.push(to)
}
</script>

<template>
  <div
    :class="
      cn(
        'pointer-events-none fixed inset-x-4 top-20 z-toast flex justify-end md:right-8 md:left-auto',
        toast?.placement === 'content' ? 'md:top-22' : 'md:top-47.5',
      )
    "
  >
    <Transition name="rise">
      <div
        v-if="toast"
        role="status"
        class="pointer-events-auto relative flex w-105 max-w-full items-center gap-3.5 overflow-hidden rounded-dialog bg-surface py-3.5 pr-3 pl-4 shadow-toast"
        @mouseenter="pauseToast"
        @mouseleave="resumeToast"
        @focusin="pauseToast"
        @focusout="resumeToast"
      >
        <BaseIcon :name="toast.icon ?? 'ai-success'" class="text-text" />
        <div class="flex min-w-0 flex-1 flex-col gap-1">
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
        <BaseCloseButton label="알림 닫기" @click="hideToast" />
        <!-- 남은 시간 막대: 길이만큼 천천히 줄어든다. 멈춘 동안은 같이 멈추고, 움직임 줄이기에서는 숨긴다. -->
        <span
          :key="toastId"
          class="absolute inset-x-0 bottom-0 h-0.5 animate-timer-shrink bg-primary-300 motion-reduce:hidden"
          :style="{
            '--timer-ms': `${TOAST_SHOW_MS}ms`,
            animationPlayState: isPaused ? 'paused' : 'running',
          }"
          aria-hidden="true"
        />
      </div>
    </Transition>
  </div>
</template>
