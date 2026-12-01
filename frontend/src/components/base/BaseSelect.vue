<script setup>
import { computed, useId } from 'vue'

// <option> 은 기본 슬롯으로 넘긴다. error 는 BaseInput 과 같이 문자열 하나.
defineOptions({ inheritAttrs: false })

const model = defineModel({ type: [String, Number], default: '' })

const props = defineProps({
  label: { type: String, default: '' },
  error: { type: String, default: '' },
  hint: { type: String, default: '' },
  required: { type: Boolean, default: false },
})

const id = useId()
const describedBy = computed(() => {
  const ids = []
  if (props.error) ids.push(`${id}-error`)
  if (props.hint) ids.push(`${id}-hint`)
  return ids.join(' ') || undefined
})
</script>

<template>
  <div class="field">
    <label v-if="label" class="field__label" :for="id">
      {{ label }}<span v-if="required" class="field__required" aria-hidden="true"> *</span>
    </label>
    <select
      :id="id"
      v-model="model"
      class="field__input"
      :class="{ 'field__input--error': error }"
      :required="required"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      v-bind="$attrs"
    >
      <slot />
    </select>
    <p v-if="hint" :id="`${id}-hint`" class="field__hint">{{ hint }}</p>
    <p v-if="error" :id="`${id}-error`" class="field__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.field__label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.field__required {
  color: var(--color-danger-600);
}

.field__input {
  width: 100%;
  min-height: var(--control-height);
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
}

.field__input--error {
  border-color: var(--color-danger-600);
}

.field__hint {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.field__error {
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}
</style>
