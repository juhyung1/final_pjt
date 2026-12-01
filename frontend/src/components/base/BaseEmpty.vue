<script setup>
defineProps({
  message: { type: String, default: '아직 보여 줄 내용이 없어요.' },
})
</script>

<template>
  <div class="empty">
    <p class="empty__message">{{ message }}</p>
    <div v-if="$slots.default" class="empty__action"><slot /></div>
  </div>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-10) var(--space-4);
  text-align: center;
}

.empty__message {
  color: var(--color-text-muted);
}
</style>
