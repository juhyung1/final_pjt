<script setup lang="ts">
import { computed, useId } from 'vue'
import { controlClass, describedByIds } from '@/utils/field'
import BaseField from './BaseField.vue'

// <option> 은 기본 슬롯으로 넘긴다. error 는 BaseInput 과 같이 문자열 하나.
defineOptions({ inheritAttrs: false })

interface Props {
  label?: string
  error?: string
  hint?: string
  required?: boolean
}

const { label = '', error = '', hint = '', required = false } = defineProps<Props>()
const model = defineModel<string | number>({ default: '' })

const id = useId()
const describedBy = computed(() => describedByIds(id, error, hint))
</script>

<template>
  <BaseField :id="id" :label="label" :error="error" :hint="hint" :required="required">
    <select
      :id="id"
      v-model="model"
      :class="controlClass(Boolean(error))"
      :required="required"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      v-bind="$attrs"
    >
      <slot />
    </select>
  </BaseField>
</template>
