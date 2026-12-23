<script setup lang="ts">
import { cn } from '@/utils/cn'

// 공유 링크 한 줄의 작은 버튼. 여러 개를 테두리 하나 안에 이어 붙여 쓴다(ShareActionGroup).
// 휴대폰에서는 ::before 로 누르는 영역만 위아래로 넓힌다(세로 44 이상). 보이는 크기는 그대로다.
interface Props {
  tone?: 'default' | 'danger'
}

const { tone = 'default' } = defineProps<Props>()
</script>

<template>
  <button
    type="button"
    :class="
      cn(
        'relative min-h-7.5 px-2.5 font-component text-xs font-medium whitespace-nowrap transition-colors duration-fast ease-out-soft first:rounded-l-md last:rounded-r-md hover:bg-primary-50 disabled:pointer-events-none disabled:opacity-50 max-md:before:absolute max-md:before:inset-x-0 max-md:before:-inset-y-2',
        tone === 'danger' ? 'text-danger-ink' : 'text-ink-soft hover:text-primary-700',
      )
    "
  >
    <slot />
  </button>
</template>
