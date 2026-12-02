<script setup>
import { ref, useId, watch } from 'vue'
import { SCRAP_REASON_MAX, SCRAP_REASON_OPTIONS } from '@/api/postings'

// 관심 공고 저장 이유: 선택지 3개 + 기타(직접 입력). v-model 은 서버에 보낼 reason 글자다.
// 이미 저장한 이유가 선택지와 같으면 그 선택지가, 다르면 기타와 그 글이 채워진다.
const model = defineModel({ type: String, default: '' })

defineProps({
  error: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const OTHER = '__other__'
const name = useId()
const otherId = useId()
const errorId = useId()

const choice = ref('')
const other = ref('')

// 바깥에서 값이 바뀌면(모달 열기, 수정할 항목 고르기) 선택과 기타 글을 다시 맞춘다.
watch(
  model,
  (value) => {
    const text = value ?? ''
    const current = choice.value === OTHER ? other.value : choice.value
    if (text === current) return
    if (!text) {
      choice.value = ''
      other.value = ''
    } else if (SCRAP_REASON_OPTIONS.includes(text)) {
      choice.value = text
      other.value = ''
    } else {
      choice.value = OTHER
      other.value = text
    }
  },
  { immediate: true },
)

function pick(value) {
  choice.value = value
  model.value = value === OTHER ? other.value : value
}

function typeOther(value) {
  other.value = value
  model.value = value
}
</script>

<template>
  <fieldset
    class="reason"
    :disabled="disabled"
    :aria-invalid="error ? 'true' : undefined"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend class="reason__legend">저장 이유 <span class="reason__required">(필수)</span></legend>
    <div class="reason__row">
      <label v-for="option in SCRAP_REASON_OPTIONS" :key="option" class="reason__option">
        <input
          class="reason__input"
          type="radio"
          :name="name"
          :value="option"
          :checked="choice === option"
          @change="pick(option)"
        />
        <span class="reason__button">{{ option }}</span>
      </label>
      <label class="reason__option">
        <input
          class="reason__input"
          type="radio"
          :name="name"
          :value="OTHER"
          :checked="choice === OTHER"
          @change="pick(OTHER)"
        />
        <span class="reason__button">기타</span>
      </label>
    </div>
    <div v-if="choice === OTHER" class="reason__other">
      <label :for="otherId" class="sr-only">기타 저장 이유</label>
      <input
        :id="otherId"
        class="reason__text"
        type="text"
        :value="other"
        :maxlength="SCRAP_REASON_MAX"
        placeholder="저장 이유를 직접 적어 주세요"
        @input="typeOther($event.target.value)"
      />
    </div>
    <p v-if="error" :id="errorId" class="reason__error" role="alert">{{ error }}</p>
  </fieldset>
</template>

<style scoped>
.reason {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.reason__legend {
  padding: 0;
  margin-bottom: var(--space-2);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.reason__required {
  color: var(--color-text-muted);
  font-weight: normal;
}

.reason__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.reason__option {
  position: relative;
}

.reason__input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}

.reason__button {
  display: inline-block;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
  background: var(--color-surface);
  cursor: pointer;
}

.reason__input:checked + .reason__button {
  border-color: var(--color-primary-600);
  background: var(--color-primary-600);
  color: var(--color-text-inverse);
}

.reason__input:focus-visible + .reason__button {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.reason__other {
  margin-top: var(--space-2);
}

.reason__text {
  width: 100%;
  padding: var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font: inherit;
}

.reason__error {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}
</style>
