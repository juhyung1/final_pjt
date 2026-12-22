<script setup lang="ts" generic="T extends string | number">
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import type { Option } from '@/types/common'

// 체크아웃의 필수 선택 칸 하나. 이름(legend)·선택지·양 끝의 뜻(hint)·오류를 묶어 보여 준다.
interface Props {
  label: string
  name: string
  options: Option<T>[]
  variant?: 'soft' | 'solid'
  hint?: string
  note?: string
  error?: string
}

const { name, variant = 'soft', hint = '', note = '', error = '' } = defineProps<Props>()
defineEmits<{ (e: 'change'): void }>()
const model = defineModel<T | null>({ required: true })
</script>

<template>
  <fieldset class="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
    <legend class="mb-2 p-0 text-sm font-semibold text-ink">
      {{ label }}<span class="ml-1 font-bold text-coral-500" aria-hidden="true">*</span>
    </legend>
    <BaseOptionGroup
      v-model="model"
      :options="options"
      :name="name"
      :label="label"
      :variant="variant"
      :invalid="!!error"
      :described-by="[error && `${name}-error`, hint && `${name}-hint`].filter(Boolean).join(' ')"
      @update:model-value="$emit('change')"
    />
    <p
      v-if="error"
      :id="`${name}-error`"
      class="animate-fade-in text-label text-danger-600"
      role="alert"
    >
      {{ error }}
    </p>
    <p v-if="hint" :id="`${name}-hint`" class="text-xs text-text-muted">{{ hint }}</p>
    <p v-if="note" class="text-xs text-text-muted">{{ note }}</p>
  </fieldset>
</template>
