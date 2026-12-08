<script setup lang="ts">
import closeIcon from '@/assets/icons/close.svg'

// Figma "버튼 / 닫기 아이콘": 그림 16px(neutral-500, 1.75px 선), 눌리는 영역 높이 32(모바일은 44), 모서리 8. label 은 스크린 리더가 읽는 이름이다.
interface Props {
  label?: string
}

const { label = '닫기' } = defineProps<Props>()
</script>

<template>
  <button
    type="button"
    class="flex size-8 shrink-0 items-center justify-center rounded-md p-0 transition-colors duration-fast ease-out-soft hover:bg-neutral-100 max-md:size-11"
    :aria-label="label"
  >
    <img :src="closeIcon" alt="" class="size-4" />
  </button>
</template>
