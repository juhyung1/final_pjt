<script setup lang="ts">
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'

// 글 반응 버튼: 아이콘과 숫자만 둔다. 누르기 전에는 색 없는 빈 아이콘, 누르면 하트는 빨강·책갈피는 파랑으로 칠하고 숫자도 같은 계열로 바꾼다.
// 누른 상태는 색만으로 알리지 않는다: 채운 모양과 aria-pressed 를 함께 쓴다.
interface Props {
  kind: 'like' | 'scrap'
  count: number
  pressed: boolean
  pending: boolean
}
const { kind, pressed } = defineProps<Props>()

const KINDS = {
  like: {
    label: '좋아요',
    on: 'heart-fill',
    off: 'heart',
    icon: 'text-heart',
    count: 'text-heart',
  },
  scrap: {
    label: '스크랩',
    on: 'bookmark-fill',
    off: 'bookmark',
    icon: 'text-scrap',
    count: 'text-scrap',
  },
} as const
</script>

<template>
  <button
    type="button"
    class="inline-flex min-h-11 min-w-16 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-4 text-ink transition duration-fast ease-out-soft hover:bg-neutral-100 active:scale-95 disabled:cursor-default"
    :aria-label="`${KINDS[kind].label} ${count}개`"
    :aria-pressed="pressed"
    :title="KINDS[kind].label"
    :disabled="pending"
  >
    <BaseIcon
      :name="pressed ? KINDS[kind].on : KINDS[kind].off"
      :class="cn('size-5', pressed && KINDS[kind].icon)"
    />
    <span
      :class="cn('font-component text-sm font-bold tabular-nums', pressed && KINDS[kind].count)"
      >{{ count }}</span
    >
  </button>
</template>
