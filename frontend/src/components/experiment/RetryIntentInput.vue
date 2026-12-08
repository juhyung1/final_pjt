<script setup lang="ts">
import { computed, useId } from 'vue'
import { RETRY_INTENT_LEVELS } from '@/api/experiments'
import BaseTextButton from '@/components/common/BaseTextButton.vue'

// 다시 하고 싶은 정도 1-5 입력. 설계서 규칙대로 버튼 5개이고, 건너뛰면 null 이다(선택 해제 버튼).
// 라디오 입력을 버튼처럼 꾸몄다. Tab 으로 묶음에 들어가 방향키로 고르고, 화면 읽기 도구는 "N점, 설명"으로 읽는다.
interface Props {
  label?: string
  error?: string
  disabled?: boolean
}

const { label = '다시 하고 싶은 정도', error = '', disabled = false } = defineProps<Props>()
const model = defineModel<number | null>({ default: null })

const name = useId()
const hint = computed(() => RETRY_INTENT_LEVELS.find((l) => l.value === model.value)?.hint ?? '')
</script>

<template>
  <fieldset class="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" :disabled="disabled">
    <legend class="float-left mb-2 flex items-center gap-1.5 p-0">
      <span class="text-label font-semibold text-ink">{{ label }}</span>
      <span class="text-xs font-normal text-ink-muted">1 전혀 · 5 무척</span>
    </legend>
    <div class="flex clear-left flex-wrap items-center gap-2">
      <label v-for="level in RETRY_INTENT_LEVELS" :key="level.value" class="relative inline-flex">
        <input
          v-model="model"
          class="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          type="radio"
          :name="name"
          :value="level.value"
          :aria-label="`${level.value}점, ${level.hint}`"
        />
        <span
          class="inline-flex h-11 w-12 items-center justify-center rounded-md border border-line bg-surface text-body-md font-semibold text-ink transition-colors duration-fast ease-out-soft peer-checked:border-primary-600 peer-checked:bg-primary-600 peer-checked:text-white peer-hover:bg-surface-soft peer-checked:peer-hover:bg-primary-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary-600"
          aria-hidden="true"
        >
          {{ level.label }}
        </span>
      </label>
      <BaseTextButton v-if="model !== null" @click="model = null">선택 안 함</BaseTextButton>
    </div>
    <p v-if="hint" class="text-xs text-ink-muted">{{ hint }}</p>
    <p v-if="error" class="text-label text-danger-600" role="alert">{{ error }}</p>
  </fieldset>
</template>
