<script setup lang="ts">
// 작성·수정 폼 위의 저장 오류 문구.
interface Props {
  message: string
  requestId: string | null
}

defineProps<Props>()
</script>

<template>
  <div class="rounded-row border border-danger-line p-3.5 text-sm text-danger-ink" role="alert">
    <p>{{ message }}</p>
    <p v-if="requestId" class="text-xs">문의 번호 {{ requestId }}</p>
  </div>
</template>
