<script setup>
defineProps({
  title: { type: String, default: '' },
  as: { type: String, default: 'section' },
})
</script>

<template>
  <component :is="as" class="card">
    <header v-if="title || $slots.header" class="card__header">
      <slot name="header"
        ><h2 class="card__title">{{ title }}</h2></slot
      >
    </header>
    <div class="card__body"><slot /></div>
    <footer v-if="$slots.footer" class="card__footer"><slot name="footer" /></footer>
  </component>
</template>

<style scoped>
.card {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.card__header,
.card__body,
.card__footer {
  padding: var(--space-4) var(--space-5);
}

.card__header {
  border-bottom: 1px solid var(--color-border);
}

.card__title {
  font-size: var(--font-size-lg);
}

.card__footer {
  border-top: 1px solid var(--color-border);
}
</style>
