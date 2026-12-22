<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// 카드(디자인 목업 v2): 흰 바탕, 얇은 선 1px, 모서리 6. 제목 아래에 선을 긋는다. 안쪽 여백은 화면마다 18·20·24 로 달라서 padding 으로 고른다.
interface Props {
  title?: string
  as?: string
  padding?: 'xs' | 'sm' | 'md' | 'lg'
  gap?: 'tight' | 'base' | 'md' | 'loose' // 카드 안 간격 10·12·16·18 (화면마다 다르다)
  radius?: 'md' | 'lg' // 목업 v2 에서는 두 값의 모양이 같다(쓰는 화면을 모두 옮긴 뒤 정리한다)
}

const {
  title = '',
  as = 'section',
  padding = 'lg',
  gap = 'base',
  radius = 'md',
} = defineProps<Props>()

const PADDING_CLASSES = { xs: 'p-4', sm: 'p-4.5', md: 'p-5', lg: 'p-6' } as const
const GAP_CLASSES = { tight: 'gap-2.5', base: 'gap-3', md: 'gap-4', loose: 'gap-4.5' } as const
const classes = computed(() =>
  cn(
    'flex flex-col border bg-surface',
    radius === 'lg' ? 'rounded-modal border-line' : 'rounded-lg border-line-card',
    GAP_CLASSES[gap],
    PADDING_CLASSES[padding],
  ),
)
</script>

<template>
  <component :is="as" :class="classes">
    <header v-if="title || $slots.header">
      <slot name="header">
        <h2 class="border-b border-line pb-3 font-heading text-title-sm text-ink">{{ title }}</h2>
      </slot>
    </header>
    <slot />
  </component>
</template>
