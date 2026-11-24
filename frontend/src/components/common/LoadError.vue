<script setup>
/**
 * 불러오기 실패 안내 + [다시 시도] (목록·상세·수정 화면 공통)
 * - retry=false: 없는 글·권한 없음처럼 다시 불러와도 같은 경우. 버튼 없이 안내만
 * - 돌아갈 링크 등은 기본 슬롯으로
 */
defineProps({
  message: { type: String, required: true },
  retry: { type: Boolean, default: true },
})
defineEmits(['retry'])
</script>

<template>
  <div class="load-error" role="alert">
    <p class="message">{{ message }}</p>
    <div v-if="retry || $slots.default" class="actions">
      <button v-if="retry" type="button" class="retry" @click="$emit('retry')">
        <span aria-hidden="true">↻</span> 다시 시도
      </button>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.load-error {
  display: grid;
  justify-items: start;
  gap: 0.75rem;
  margin: 0.5rem 0 1rem;
  padding: 1rem 1.15rem;
  border: 1px solid var(--line);
  border-left: 3px solid var(--danger);
  border-radius: var(--radius-sm);
  background: var(--surface);
}
.message {
  margin: 0;
  color: var(--danger);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  font-size: 0.9rem;
}
.retry {
  padding: 0.4rem 0.95rem;
  border-radius: 999px;
  font-weight: 600;
}
</style>
