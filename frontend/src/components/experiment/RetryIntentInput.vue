<script setup>
import { computed, useId } from 'vue'
import { RETRY_INTENT_LEVELS } from '@/api/experiments'

// 다시 하고 싶은 정도 1-5 입력. 설계서 규칙대로 버튼 5개이고, 건너뛰면 null 이다(선택 해제 버튼).
// 라디오 입력을 버튼처럼 꾸몄다. Tab 으로 묶음에 들어가 방향키로 고르고, 화면 읽기 도구는 "N점, 설명"으로 읽는다.
const model = defineModel({ type: Number, default: null })

defineProps({
  label: { type: String, default: '다시 하고 싶은 정도' },
  error: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const name = useId()
const hint = computed(() => RETRY_INTENT_LEVELS.find((l) => l.value === model.value)?.hint ?? '')
</script>

<template>
  <fieldset class="intent" :disabled="disabled">
    <legend class="intent__legend">{{ label }} (선택)</legend>
    <div class="intent__row">
      <label v-for="level in RETRY_INTENT_LEVELS" :key="level.value" class="intent__option">
        <input
          v-model="model"
          class="intent__input"
          type="radio"
          :name="name"
          :value="level.value"
          :aria-label="`${level.value}점, ${level.hint}`"
        />
        <span class="intent__button" aria-hidden="true">{{ level.label }}</span>
      </label>
      <button v-if="model !== null" type="button" class="intent__clear" @click="model = null">
        선택 안 함
      </button>
    </div>
    <p class="intent__hint" :class="{ 'intent__hint--empty': !hint }">
      {{ hint || '1은 다시 하고 싶지 않아요, 5는 꼭 다시 하고 싶어요. 건너뛰어도 돼요.' }}
    </p>
    <p v-if="error" class="intent__error" role="alert">{{ error }}</p>
  </fieldset>
</template>

<style scoped>
.intent {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.intent__legend {
  padding: 0;
  margin-bottom: var(--space-1);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.intent__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.intent__option {
  position: relative;
  display: inline-flex;
}

.intent__input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.intent__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--control-height);
  min-height: var(--control-height);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  font-weight: var(--font-weight-medium);
}

.intent__input:hover + .intent__button {
  background: var(--color-neutral-100);
}

.intent__input:checked + .intent__button {
  background: var(--color-primary-600);
  border-color: var(--color-primary-600);
  color: var(--color-text-inverse);
}

.intent__input:focus-visible + .intent__button {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.intent__input:disabled {
  cursor: not-allowed;
}

.intent__clear {
  min-height: 32px;
  padding: 0 var(--space-3);
  border: 0;
  background: transparent;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  text-decoration: underline;
}

.intent__hint {
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.intent__error {
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}
</style>
