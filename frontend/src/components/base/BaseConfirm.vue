<script setup>
import BaseButton from './BaseButton.vue'
import BaseModal from './BaseModal.vue'

// 되돌릴 수 없는 동작을 한 번 더 묻는 작은 확인창(BaseModal 기반).
// 확인을 누르면 confirm 이벤트가 나가고, 닫는 것은 부모가 v-model 로 한다.
// loading 중에는 닫히지 않는다. error 는 확인창 안에 보여 준다.
const open = defineModel({ type: Boolean, default: false })

const props = defineProps({
  title: { type: String, required: true },
  message: { type: String, default: '' },
  confirmLabel: { type: String, default: '확인' },
  cancelLabel: { type: String, default: '취소' },
  danger: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

defineEmits(['confirm'])

function onUpdate(value) {
  if (!props.loading) open.value = value
}
</script>

<template>
  <BaseModal :model-value="open" :title="title" @update:model-value="onUpdate">
    <p v-if="message" class="confirm__message">{{ message }}</p>
    <slot />
    <p v-if="error" class="confirm__error" role="alert">{{ error }}</p>
    <template #footer>
      <BaseButton variant="secondary" :disabled="loading" @click="open = false">
        {{ cancelLabel }}
      </BaseButton>
      <BaseButton
        :variant="danger ? 'danger' : 'primary'"
        :loading="loading"
        @click="$emit('confirm')"
      >
        {{ confirmLabel }}
      </BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.confirm__message {
  white-space: pre-line;
}

.confirm__error {
  margin-top: var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}
</style>
