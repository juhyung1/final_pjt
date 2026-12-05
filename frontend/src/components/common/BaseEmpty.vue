<script setup lang="ts">
interface Props {
  message?: string
}

const { message = '아직 보여 줄 내용이 없어요.' } = defineProps<Props>()
</script>

<template>
  <div class="flex flex-col items-center gap-4 px-4 py-10 text-center">
    <p class="text-body-sm text-ink-muted">{{ message }}</p>
    <div v-if="$slots.default"><slot /></div>
  </div>
</template>
