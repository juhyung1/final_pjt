<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

interface Props {
  size?: 'sm' | 'md' | 'lg'
  label?: string
}

const { size = 'md', label = '불러오는 중' } = defineProps<Props>()

const SIZE_CLASSES = { sm: 'size-4', md: 'size-6', lg: 'size-10 border-3' } as const

const classes = computed(() =>
  cn(
    'inline-block animate-spin rounded-full border-2 border-line border-t-primary align-middle',
    SIZE_CLASSES[size],
  ),
)
</script>

<template>
  <span :class="classes" role="status">
    <span class="sr-only">{{ label }}</span>
  </span>
</template>
