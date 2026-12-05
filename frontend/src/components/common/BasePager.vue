<script setup lang="ts">
import BaseButton from './BaseButton.vue'

// 이전 / n / m / 다음. page 는 0 부터 시작한다.
interface Props {
  page: number
  totalPages: number
}

const { page, totalPages } = defineProps<Props>()
defineEmits<{ (e: 'change', page: number): void }>()
</script>

<template>
  <nav class="flex items-center justify-center gap-4" aria-label="페이지 이동">
    <BaseButton
      variant="secondary"
      size="sm"
      :disabled="page <= 0"
      @click="$emit('change', page - 1)"
    >
      이전
    </BaseButton>
    <span class="font-number text-label text-ink-soft">{{ page + 1 }} / {{ totalPages }}</span>
    <BaseButton
      variant="secondary"
      size="sm"
      :disabled="page + 1 >= totalPages"
      @click="$emit('change', page + 1)"
    >
      다음
    </BaseButton>
  </nav>
</template>
