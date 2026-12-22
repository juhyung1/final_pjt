<script setup lang="ts">
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'

// 글 반응 버튼: 아이콘과 숫자만 둔다. 색은 숫자에만 준다(좋아요 빨강, 스크랩 노랑). 누른 상태는 채운 아이콘과 aria-pressed 로 알린다.
interface Props {
  kind: 'like' | 'scrap'
  count: number
  pressed: boolean
  pending: boolean
}
const { kind, pressed } = defineProps<Props>()

const KINDS = {
  like: { label: '좋아요', on: 'heart-fill', off: 'heart', count: 'text-heart' },
  scrap: { label: '스크랩', on: 'star', off: 'star-outline', count: 'text-scrap' },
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
    <BaseIcon :name="pressed ? KINDS[kind].on : KINDS[kind].off" class="size-5" />
    <span :class="cn('font-component text-sm font-bold tabular-nums', KINDS[kind].count)">{{
      count
    }}</span>
  </button>
</template>
