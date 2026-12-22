<script setup lang="ts">
import closeIcon from '@/assets/icons/close.svg'
import { cn } from '@/utils/cn'
import BaseTooltip from './BaseTooltip.vue'

// Figma "버튼 / 닫기 아이콘": 그림 16px(neutral-500, 1.75px 선), 눌리는 영역 높이 32(모바일은 44), 모서리 8. label 은 스크린 리더가 읽는 이름이다.
// 어두운 바탕(토스트) 위에서는 isOnDark 로 그림을 흰색으로 바꾼다.
interface Props {
  label?: string
  isOnDark?: boolean
}

// 말풍선(BaseTooltip)이 루트라서 class·onClick 같은 속성은 버튼에 직접 단다.
defineOptions({ inheritAttrs: false })
const { label = '닫기', isOnDark = false } = defineProps<Props>()
</script>

<template>
  <BaseTooltip v-slot="{ describedby }" :text="label">
    <button
      v-bind="$attrs"
      type="button"
      :class="
        cn(
          'flex size-8 shrink-0 items-center justify-center rounded-md p-0 transition-colors duration-fast ease-out-soft max-md:size-11',
          isOnDark ? 'hover:bg-white/15' : 'hover:bg-neutral-100',
        )
      "
      :aria-label="label"
      :aria-describedby="describedby"
    >
      <img :src="closeIcon" alt="" :class="cn('size-4', isOnDark && 'brightness-0 invert')" />
    </button>
  </BaseTooltip>
</template>
