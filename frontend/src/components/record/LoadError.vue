<script setup>
// 불러오기 오류 문구 + 문의용 requestId. 버튼(다시 시도·목록으로)은 기본 슬롯으로 넘긴다.
defineProps({
  message: { type: String, required: true },
  requestId: { type: String, default: null },
})
</script>

<template>
  <div class="load-error" role="alert">
    <p class="load-error__message">{{ message }}</p>
    <p v-if="requestId" class="load-error__id">문의 번호 {{ requestId }}</p>
    <div v-if="$slots.default" class="load-error__actions"><slot /></div>
  </div>
</template>

<style scoped>
.load-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-10) var(--space-4);
  text-align: center;
}

.load-error__message {
  color: var(--color-danger-600);
}

.load-error__id {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.load-error__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
}
</style>
