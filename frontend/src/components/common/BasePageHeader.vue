<script setup lang="ts">
// Figma 화면 제목 블록(간격 6px): 위에 작은 경로 글자(12px 굵게 primary-600), 큰 제목(Jalnan Gothic 34px, ink),
// 설명 한 줄(15px, ink-soft). 오른쪽 버튼은 기본 슬롯으로 넘긴다.
interface Props {
  eyebrow?: string
  title: string
  description?: string
}

const { eyebrow = '', description = '' } = defineProps<Props>()
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-4" data-tour="page-header">
    <div class="flex min-w-0 flex-col gap-1.5">
      <p v-if="eyebrow" class="text-xs font-semibold text-primary-600">{{ eyebrow }}</p>
      <h1 tabindex="-1" class="font-heading text-display text-ink">{{ title }}</h1>
      <p v-if="description" class="text-body-md text-ink-soft">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-4" data-tour="page-actions"><slot /></div>
  </header>
</template>
