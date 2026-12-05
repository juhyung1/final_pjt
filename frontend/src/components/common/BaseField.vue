<script setup lang="ts">
// 라벨·도움말·오류 문구를 입력칸 둘레에 붙여 준다. BaseInput / BaseSelect / BaseTextarea 가 함께 쓴다.
// 입력칸의 id 는 부모가 만들어 넘기고, 오류·도움말 문구의 id 는 `${id}-error`, `${id}-hint` 로 정해져 있다.
interface Props {
  id: string
  label?: string
  error?: string
  hint?: string
  required?: boolean
}

const { label = '', error = '', hint = '', required = false } = defineProps<Props>()
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5">
    <label v-if="label" class="text-label font-semibold text-ink" :for="id">
      {{ label
      }}<span v-if="required" class="ml-0.5 font-bold text-required" aria-hidden="true">*</span>
    </label>
    <slot />
    <p v-if="hint" :id="`${id}-hint`" class="text-caption text-ink-muted">{{ hint }}</p>
    <p v-if="error" :id="`${id}-error`" class="text-caption text-danger-ink" role="alert">
      {{ error }}
    </p>
  </div>
</template>
