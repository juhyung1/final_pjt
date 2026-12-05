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
  <fieldset class="m-0 min-w-0 border-0 p-0" :disabled="disabled">
    <legend class="mb-1 p-0 text-body-sm font-medium text-ink">{{ label }} (선택)</legend>
    <div class="flex flex-wrap items-center gap-2">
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
          class="inline-flex h-11 min-w-11 items-center justify-center rounded-control border border-line bg-white px-3 font-number text-body-md font-semibold text-ink peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-hover:bg-surface-soft peer-checked:peer-hover:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
          aria-hidden="true"
        >
          {{ level.label }}
        </span>
      </label>
      <BaseTextButton v-if="model !== null" @click="model = null">선택 안 함</BaseTextButton>
    </div>
    <p class="mt-1 text-label text-ink-muted">
      {{ hint || '1은 다시 하고 싶지 않아요, 5는 꼭 다시 하고 싶어요. 건너뛰어도 돼요.' }}
    </p>
    <p v-if="error" class="mt-1 text-label text-danger-ink" role="alert">{{ error }}</p>
  </fieldset>
</template>
