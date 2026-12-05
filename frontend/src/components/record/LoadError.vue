<script setup lang="ts">
interface Props {
  message: string
  requestId?: string | null
}

defineProps<Props>()
</script>

<template>
  <div class="flex flex-col items-center gap-3 px-4 py-10 text-center" role="alert">
    <p class="text-danger-ink">{{ message }}</p>
    <p v-if="requestId" class="text-caption text-ink-muted">문의 번호 {{ requestId }}</p>
    <div v-if="$slots.default" class="flex flex-wrap justify-center gap-2"><slot /></div>
  </div>
</template>
