<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'
import type { StatusMark } from '@/utils/statusMark'

// 상태 표시: 진행 정도가 보이는 동그라미 + 글자(12/23 사용자 결정). 종류·역량 같은 분류는 BaseChip 을 쓴다.
// 뜻은 옆 글자가 전하므로 그림은 장식(aria-hidden)이다. 글자 없이 그림만 쓰지 않는다.
interface Props {
  mark: StatusMark
  /** mark 가 active 일 때 채운 정도(0~1) */
  fill?: number
  size?: 'sm' | 'md'
}

const { mark, fill = 0.5, size = 'sm' } = defineProps<Props>()

const MARK_COLORS: Record<StatusMark, string> = {
  todo: 'text-ink-muted',
  active: 'text-primary-600',
  on: 'text-primary-600',
  waiting: 'text-warning-600',
  attention: 'text-warning-600',
  done: 'text-ink',
  stopped: 'text-ink-muted',
  failed: 'text-danger-600',
}

// 반지름 2.25 원을 굵기 4.5 로 그으면 속이 찬 원이 된다. 그 선을 fill 만큼만 그어 부채꼴로 채운다.
const PIE_LENGTH = 2 * Math.PI * 2.25
const pie = computed(() => `${PIE_LENGTH * Math.min(1, Math.max(0, fill))} ${PIE_LENGTH}`)
const isFilled = computed(() => mark === 'done' || mark === 'failed')
</script>

<template>
  <span
    :class="
      cn(
        'inline-flex max-w-full items-center font-component font-semibold text-ink',
        size === 'md' ? 'gap-2 text-body-md' : 'gap-1.5 text-xs',
      )
    "
  >
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      :data-mark="mark"
      :class="cn('shrink-0', size === 'md' ? 'size-4.5' : 'size-4', MARK_COLORS[mark])"
    >
      <circle v-if="isFilled" cx="8" cy="8" r="7" fill="currentColor" stroke="none" />
      <circle
        v-else
        cx="8"
        cy="8"
        r="6"
        :stroke-dasharray="mark === 'todo' ? '1.8 2.91' : undefined"
      />
      <circle
        v-if="mark === 'active'"
        cx="8"
        cy="8"
        r="2.25"
        stroke-width="4.5"
        stroke-linecap="butt"
        :stroke-dasharray="pie"
        transform="rotate(-90 8 8)"
      />
      <circle v-else-if="mark === 'on'" cx="8" cy="8" r="2.75" fill="currentColor" stroke="none" />
      <path v-else-if="mark === 'waiting'" d="M8 5V8L10 9.25" />
      <path v-else-if="mark === 'attention'" d="M8 4.9V8.4M8 11V11.05" />
      <path v-else-if="mark === 'stopped'" d="M5.5 8H10.5" />
      <path v-else-if="mark === 'done'" class="stroke-surface" d="M5 8.2L7.1 10.3L11 6" />
      <path
        v-else-if="mark === 'failed'"
        class="stroke-surface"
        d="M5.75 5.75L10.25 10.25M10.25 5.75L5.75 10.25"
      />
    </svg>
    <span class="min-w-0 truncate"><slot /></span>
  </span>
</template>
