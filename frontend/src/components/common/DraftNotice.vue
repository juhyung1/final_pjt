<script setup lang="ts">
import BaseTextButton from './BaseTextButton.vue'

// 임시저장된 내용을 불러왔다는 안내 한 줄과 "버리기" 글자 버튼(composables/useDraft.ts). 버리면 처음 값으로 돌아간다.
defineEmits<{ (e: 'discard'): void }>()
</script>

<template>
  <p
    class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-row bg-chip-neutral px-4 py-3 text-sm text-ink"
    role="status"
  >
    임시저장된 내용을 불러왔어요
    <BaseTextButton @click="$emit('discard')">버리기</BaseTextButton>
  </p>
</template>
