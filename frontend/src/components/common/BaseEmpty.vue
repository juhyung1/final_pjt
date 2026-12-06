<script setup lang="ts">
// 빈 상태. message 만 있으면 흐린 한 줄, title 이 있으면 Figma 0건 화면처럼 굵은 제목(17px) + 설명 + 버튼 슬롯이다.
interface Props {
  message?: string
  title?: string
}

const { message = '아직 보여 줄 내용이 없어요.', title = '' } = defineProps<Props>()
</script>

<template>
  <div class="flex flex-col items-center gap-3 px-4 py-10 text-center">
    <p v-if="title" class="font-heading text-title-sm text-ink">{{ title }}</p>
    <p :class="title ? 'text-label text-ink-soft' : 'text-sm text-ink-muted'">{{ message }}</p>
    <div v-if="$slots.default" class="mt-1"><slot /></div>
  </div>
</template>
