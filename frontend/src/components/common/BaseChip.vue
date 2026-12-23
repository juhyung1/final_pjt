<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// 칩: 안쪽 여백 10×4, 글자 12px 보통 굵기(S-Core Dream 500). 디자인 목업 v2 는 모서리 4px 하나라 shape 두 값의 모양이 같다
// (쓰는 화면을 모두 옮긴 뒤 shape 를 정리한다).
// tone 은 배경/글자 색 조합이다(화면에 쓰인 조합을 전부 담았다).
//   primary primary-50/primary-800 · neutral chip-neutral/ink-soft · success success-50/success-600
//   notice warning-50/warning-600 · danger danger-50/danger-600 · alert danger-50/warning-600("오래됨"·"안내")
//   idle chip-idle/ink-soft("미지원") · tag neutral-100/neutral-700(사람·역량 태그) · strong primary-50/primary-700
//   mint mint-50/mint-700 · purple purple-50/purple-700(직무별 역량 색)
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
    | 'mint'
    | 'purple'
    | 'danger-inverse'
  shape?: 'rounded' | 'pill'
  // true 면 슬롯을 감싸지 않고 그대로 둔다(칩 안에 × 버튼 같은 동작이 같이 들어갈 때: 글자만 truncate 하는 건 쓰는 쪽이 맡는다)
  actions?: boolean
}

const { tone = 'primary', actions = false } = defineProps<Props>()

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
  mint: 'bg-mint-50 text-mint-700',
  purple: 'bg-purple-50 text-purple-700',
  'danger-inverse': 'bg-white text-danger-600',
} as const

const classes = computed(() =>
  cn(
    'inline-flex max-w-full items-center px-2.5 py-1 text-xs font-medium whitespace-nowrap',
    'rounded-chip font-component',
    tone === 'tag' && 'py-0.75',
    TONE_CLASSES[tone],
  ),
)
</script>

<template>
  <!-- 안쪽 span 이 min-w-0 truncate 라서 칩이 들어 있는 칸보다 길면 잘리고(…) 칸 밖으로 넘치지 않는다.
       actions 칩은 flex 줄을 그대로 둬서 × 버튼이 글자 옆에 남고 넓힌 누르는 영역도 잘리지 않는다 -->
  <span v-if="actions" :class="classes"><slot /></span>
  <span v-else :class="classes"
    ><span class="min-w-0 truncate"><slot /></span
  ></span>
</template>
