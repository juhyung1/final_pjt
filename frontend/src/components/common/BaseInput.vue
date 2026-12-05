<script setup lang="ts">
import { computed, useId } from 'vue'
import { controlClass, describedByIds } from '@/utils/field'
import BaseField from './BaseField.vue'

// error 는 문자열 하나. 서버 fieldErrors([{ field, reason }])는 부모에서 해당 field 의 reason 을 골라 넘긴다.
// type, placeholder 같은 나머지 속성은 <input> 으로 그대로 넘어간다.
defineOptions({ inheritAttrs: false })

interface Props {
  label?: string
  type?: string
  error?: string
  hint?: string
  required?: boolean
}

const { label = '', type = 'text', error = '', hint = '', required = false } = defineProps<Props>()
const model = defineModel<string | number>({ default: '' })

const id = useId()
const describedBy = computed(() => describedByIds(id, error, hint))
</script>

<template>
  <BaseField :id="id" :label="label" :error="error" :hint="hint" :required="required">
    <input
      :id="id"
      v-model="model"
      :class="controlClass(Boolean(error))"
      :type="type"
      :required="required"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      v-bind="$attrs"
    />
  </BaseField>
</template>
