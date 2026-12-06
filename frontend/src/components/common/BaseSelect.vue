<script setup lang="ts">
import { computed, useId } from 'vue'
import { cn } from '@/utils/cn'
import { controlClass, describedByIds } from '@/utils/field'
import BaseField from './BaseField.vue'

// <option> 은 기본 슬롯으로 넘긴다. error 는 BaseInput 과 같이 문자열 하나.
// Figma 선택 칸의 "펼침 표시"(10×5, text-muted 1.5px)는 <select> 의 기본 화살표를 끄고 따로 그린다.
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
    <div class="relative">
      <select
        :id="id"
        v-model="model"
        :class="cn(controlClass(Boolean(error)), 'appearance-none pr-9')"
        :required="required"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        v-bind="$attrs"
      >
        <slot />
      </select>
      <svg
        class="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-ink-soft"
        width="10"
        height="5"
        viewBox="0 0 10 5"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M1 .75 5 4.25 9 .75"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </div>
  </BaseField>
</template>
