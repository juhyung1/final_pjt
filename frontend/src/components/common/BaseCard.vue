<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// Figma 카드: 흰 바탕, 테두리 line-card 1px, 모서리 12. 안쪽 여백은 화면마다 18·20·24 로 달라서 padding 으로 고른다.
interface Props {
  title?: string
  as?: string
  padding?: 'xs' | 'sm' | 'md' | 'lg'
  gap?: 'tight' | 'base' | 'md' | 'loose' // 카드 안 간격 10·12·16·18 (화면마다 다르다)
  radius?: 'md' | 'lg' // md: 모서리 12·테두리 line-card(기본), lg: 모서리 16·테두리 line(홈·마이페이지·프로필 카드)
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
        <h2 class="font-heading text-lg text-ink">{{ title }}</h2>
      </slot>
    </header>
    <slot />
  </component>
</template>
