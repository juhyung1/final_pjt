<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// Figma 칩: 안쪽 여백 10×4, 글자 12px 굵게(NanumSquare Neo 600). 모양은 모서리 13px(shape="rounded", 화면 프레임 188곳)
// 또는 알약(shape="pill", "칩 / 공고 상태" 컴포넌트·태그).
// tone 은 배경/글자 색 조합이다(화면에 쓰인 조합을 전부 담았다).
//   primary primary-50/primary-800 · neutral chip-neutral/ink-soft · success success-50/success-600
//   notice warning-50/warning-600 · danger danger-50/danger-600 · alert danger-50/warning-600("오래됨"·"안내")
//   idle chip-idle/ink-soft("미지원") · tag neutral-100/neutral-700(사람·역량 태그) · strong primary-50/primary-700
//   dark ink/white("후"·ADMIN 같은 강조) · danger-inverse white/danger-600(연한 빨강 띠 위의 "실패" 칩)
interface Props {
  tone?:
    | 'primary'
    | 'neutral'
    | 'success'
    | 'notice'
    | 'danger'
    | 'alert'
    | 'idle'
    | 'tag'
    | 'strong'
    | 'dark'
    | 'danger-inverse'
  shape?: 'rounded' | 'pill'
}

const { tone = 'primary', shape = 'rounded' } = defineProps<Props>()

const TONE_CLASSES = {
  primary: 'bg-primary-50 text-primary-800',
  neutral: 'bg-chip-neutral text-ink-soft',
  success: 'bg-success-50 text-success-600',
  notice: 'bg-warning-50 text-warning-600',
  danger: 'bg-danger-50 text-danger-600',
  alert: 'bg-danger-50 text-warning-600',
  idle: 'bg-chip-idle text-ink-soft',
  tag: 'bg-neutral-100 text-neutral-700',
  strong: 'bg-primary-50 text-primary-700',
  dark: 'bg-ink text-white',
  'danger-inverse': 'bg-white text-danger-600',
} as const

const classes = computed(() =>
  cn(
    'inline-flex max-w-full items-center px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
    shape === 'pill' ? 'rounded-full' : 'rounded-chip',
    tone === 'tag' && 'py-0.75',
    TONE_CLASSES[tone],
  ),
)
</script>

<template>
  <!-- 안쪽 span 이 min-w-0 truncate 라서 칩이 들어 있는 칸보다 길면 잘리고(…) 칸 밖으로 넘치지 않는다 -->
  <span :class="classes"
    ><span class="min-w-0 truncate"><slot /></span
  ></span>
</template>
