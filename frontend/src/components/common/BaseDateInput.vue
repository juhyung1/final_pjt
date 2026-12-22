<script setup lang="ts">
import { computed, nextTick, ref, useAttrs, useId } from 'vue'
import { useDateText } from '@/composables/useDateText'
import { useErrorShake } from '@/composables/useErrorShake'
import { cn } from '@/utils/cn'
import { controlClass, describedByIds } from '@/utils/field'
import BaseDatePickerPopup from './BaseDatePickerPopup.vue'
import BaseField from './BaseField.vue'
import BaseIcon from './BaseIcon.vue'

// 날짜 칸: 'YYYY-MM-DD' 를 직접 치거나 달력 버튼(Alt+↓)으로 고른다. 모양·속성은 BaseInput 과 같다.
// 브라우저의 type="date" 를 쓰지 않는 까닭: Chrome 의 연도 목록은 스크롤 막대가 가운데 고정돼 있고 CSS 로 고칠 수 없다.
// @input·@change 등 나머지 속성은 <input> 으로 넘어간다. blur 는 초점이 칸·버튼·선택 창을 모두 벗어날 때만 알린다.
defineOptions({ inheritAttrs: false })

interface Props {
  label?: string
  error?: string
  hint?: string
  invalid?: boolean
  required?: boolean
  disabled?: boolean
  min?: string
  max?: string
}

const {
  label = '',
  error = '',
  hint = '',
  invalid = false,
  required = false,
  disabled = false,
  min = '',
  max = '',
} = defineProps<Props>()
const emit = defineEmits<{ (e: 'blur', event: FocusEvent): void }>()
const model = defineModel<string>({ default: '' })

const id = useId()
const attrs = useAttrs()
const name = computed(() => label || String(attrs['aria-label'] ?? '날짜'))
const rootRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)

const { text, formatError, edit, commit } = useDateText(model, {
  input: inputRef,
  min: () => min,
  max: () => max,
  isDisabled: () => disabled,
})
const shownError = computed(() => formatError.value || error)
const describedBy = computed(() => describedByIds(id, shownError.value, hint))
const { isShaking, onShakeEnd } = useErrorShake(() => error)

const isOpen = ref(false)
let opener: HTMLElement | null = null

function openPicker(event: Event) {
  if (disabled) return
  opener = event.currentTarget as HTMLElement
  isOpen.value = true
}
async function closePicker() {
  await nextTick() // 선택 창이 닫힌 뒤에야 바깥 칸에 초점을 줄 수 있다
  opener?.focus()
  isOpen.value = false
}
// 고른 날짜도 손으로 친 것처럼 input·change 를 보낸다. 화면의 @input·@change 와 모달의 "작성 중" 확인이 그대로 동작한다.
function pick(date: string) {
  const input = inputRef.value
  if (input && input.value !== date) {
    input.value = date
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }
  closePicker()
}
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') commit()
  else if (event.altKey && event.key === 'ArrowDown') {
    event.preventDefault()
    openPicker(event)
  }
}
function onFocusOut(event: FocusEvent) {
  if (isOpen.value || rootRef.value?.contains(event.relatedTarget as Node | null)) return
  commit()
  emit('blur', event)
}
</script>

<template>
  <BaseField :id="id" :label="label" :error="shownError" :hint="hint" :required="required">
    <div
      ref="rootRef"
      :class="cn('relative', isShaking && 'animate-shake')"
      @animationend="onShakeEnd"
      @focusout="onFocusOut"
    >
      <input
        :id="id"
        ref="inputRef"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        placeholder="YYYY-MM-DD"
        :value="text"
        :class="cn(controlClass(Boolean(shownError) || invalid), 'pr-9')"
        :required="required"
        :disabled="disabled"
        :aria-invalid="shownError || invalid ? 'true' : undefined"
        :aria-describedby="describedBy"
        @input="edit(($event.target as HTMLInputElement).value)"
        @change="commit"
        @keydown="onKeydown"
        v-bind="$attrs"
      />
      <button
        type="button"
        class="absolute top-1/2 right-0.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted hover:text-primary-600 disabled:pointer-events-none disabled:opacity-50"
        :disabled="disabled"
        :aria-label="`${name} 달력 열기`"
        aria-haspopup="dialog"
        :aria-expanded="isOpen"
        @mousedown.prevent
        @click="openPicker"
      >
        <BaseIcon name="calendar" />
      </button>
      <BaseDatePickerPopup
        v-if="isOpen && rootRef"
        :value="model"
        :min="min"
        :max="max"
        :name="name"
        :anchor="rootRef"
        :can-clear="!required"
        @pick="pick"
        @close="closePicker"
      />
    </div>
  </BaseField>
</template>
