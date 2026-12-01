<script setup>
import BaseSpinner from './BaseSpinner.vue'

defineProps({
  variant: { type: String, default: 'primary' }, // primary | secondary | ghost | danger
  size: { type: String, default: 'md' }, // sm | md | lg
  type: { type: String, default: 'button' },
  loading: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  block: { type: Boolean, default: false },
})
</script>

<template>
  <button
    class="btn"
    :class="[`btn--${variant}`, `btn--${size}`, { 'btn--block': block }]"
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
  >
    <BaseSpinner v-if="loading" size="sm" label="처리 중" />
    <slot />
  </button>
</template>

<style scoped>
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  font-weight: var(--font-weight-medium);
  line-height: 1;
  white-space: nowrap;
  transition: background-color 0.15s;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn--sm {
  min-height: 32px;
  padding: var(--space-1) var(--space-3);
  font-size: var(--font-size-sm);
}

.btn--md {
  min-height: var(--control-height);
  padding: var(--space-2) var(--space-4);
  font-size: var(--font-size-md);
}

.btn--lg {
  min-height: 48px;
  padding: var(--space-3) var(--space-6);
  font-size: var(--font-size-lg);
}

.btn--block {
  display: flex;
  width: 100%;
}

.btn--primary {
  background: var(--color-primary-600);
  color: var(--color-text-inverse);
}

.btn--primary:hover:not(:disabled) {
  background: var(--color-primary-700);
}

.btn--secondary {
  background: var(--color-surface);
  color: var(--color-text);
  border-color: var(--color-border-strong);
}

.btn--secondary:hover:not(:disabled) {
  background: var(--color-neutral-100);
}

.btn--ghost {
  background: transparent;
  color: var(--color-primary-600);
}

.btn--ghost:hover:not(:disabled) {
  background: var(--color-primary-50);
}

.btn--danger {
  background: var(--color-danger-600);
  color: var(--color-text-inverse);
}

.btn--danger:hover:not(:disabled) {
  background: var(--color-danger-700);
}
</style>
