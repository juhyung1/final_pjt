<script setup lang="ts">
// 라벨·도움말·오류 문구를 입력칸 둘레에 붙여 준다. BaseInput / BaseSelect / BaseTextarea 가 함께 쓴다.
// 입력칸의 id 는 부모가 만들어 넘기고, 오류·도움말 문구의 id 는 `${id}-error`, `${id}-hint` 로 정해져 있다.
// Figma 컴포넌트 세트(폼 / 입력 칸): 라벨 14px 굵게, 필수 표시 coral-500, 도움말 12px text-muted, 오류 13px danger-600, 간격 4px.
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
  <div class="flex min-w-0 flex-col gap-1">
    <label v-if="label" class="font-body text-sm font-semibold text-text" :for="id">
      {{ label
      }}<span v-if="required" class="ml-0.5 text-sm font-bold text-coral-500" aria-hidden="true"
        >*</span
      >
    </label>
    <slot />
    <p v-if="hint" :id="`${id}-hint`" class="text-xs text-text-muted">{{ hint }}</p>
    <p
      v-if="error"
      :id="`${id}-error`"
      :key="error"
      class="animate-fade-in text-label text-danger-600"
      role="alert"
    >
      {{ error }}
    </p>
  </div>
</template>
