<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// Figma 카드: 흰 바탕, 테두리 line-card 1px, 모서리 12. 안쪽 여백은 화면마다 18·20·24 로 달라서 padding 으로 고른다.
interface Props {
  title?: string
  as?: string
  padding?: 'sm' | 'md' | 'lg'
}

const { title = '', as = 'section', padding = 'lg' } = defineProps<Props>()

const PADDING_CLASSES = { sm: 'p-4.5', md: 'p-5', lg: 'p-6' } as const
const classes = computed(() =>
  cn('flex flex-col gap-3 rounded-lg border border-line-card bg-surface', PADDING_CLASSES[padding]),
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
