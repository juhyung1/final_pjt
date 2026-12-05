<script setup lang="ts">
import closeIcon from '@/assets/icons/close.svg'

// Figma "버튼 / 닫기 아이콘": 그림 16px, 눌리는 영역 32×32. label 은 스크린 리더가 읽는 이름이다.
interface Props {
  label?: string
}

const { label = '닫기' } = defineProps<Props>()
</script>

<template>
  <button
    type="button"
    class="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent p-0 hover:bg-surface-soft"
    :aria-label="label"
  >
    <img :src="closeIcon" alt="" class="size-4" />
  </button>
</template>
