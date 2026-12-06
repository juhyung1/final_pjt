<script setup lang="ts">
import { computed, useId } from 'vue'
import { cn } from '@/utils/cn'
import { controlClass, describedByIds } from '@/utils/field'
import BaseField from './BaseField.vue'

// 여러 줄 입력. 줄 수는 rows 속성으로 정한다. error 는 BaseInput 과 같이 문자열 하나.
defineOptions({ inheritAttrs: false })

interface Props {
  label?: string
  error?: string
  hint?: string
  required?: boolean
}

const { label = '', error = '', hint = '', required = false } = defineProps<Props>()
const model = defineModel<string>({ default: '' })

const id = useId()
const describedBy = computed(() => describedByIds(id, error, hint))
</script>

<template>
  <BaseField :id="id" :label="label" :error="error" :hint="hint" :required="required">
    <textarea
      :id="id"
      v-model="model"
      :class="cn(controlClass(Boolean(error)), 'resize-y')"
      :required="required"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      v-bind="$attrs"
    ></textarea>
  </BaseField>
</template>
