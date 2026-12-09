<script setup lang="ts">
// S-10 카드 제목 줄(간격 12): 제목(Jalnan Gothic 18px), 옆에 칩(선택), 오른쪽 끝에 12px 흐린 안내 글자.
interface Props {
  title: string
  hint?: string
}

const { hint = '' } = defineProps<Props>()
</script>

<template>
  <div class="flex items-center gap-3">
    <h2 class="font-heading text-lg text-ink">{{ title }}</h2>
    <slot />
    <p v-if="hint" class="ml-auto text-xs text-ink-muted">{{ hint }}</p>
  </div>
</template>
