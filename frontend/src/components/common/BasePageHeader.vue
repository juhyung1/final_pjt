<script setup lang="ts">
// Figma 화면 제목 블록: 위에 작은 경로 글자, 큰 제목, 설명 한 줄. 오른쪽 버튼은 기본 슬롯으로 넘긴다.
interface Props {
  eyebrow?: string
  title: string
  description?: string
}

const { eyebrow = '', description = '' } = defineProps<Props>()
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="flex min-w-0 flex-col gap-1.5">
      <p v-if="eyebrow" class="text-caption font-semibold text-primary">{{ eyebrow }}</p>
      <h1 class="font-heading text-display font-bold text-ink">{{ title }}</h1>
      <p v-if="description" class="text-body-md text-ink-soft">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="flex gap-2"><slot /></div>
  </header>
</template>
