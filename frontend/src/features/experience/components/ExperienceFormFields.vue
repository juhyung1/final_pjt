<script setup lang="ts">
import { EXPERIENCE_TYPES } from '@/api/experiences'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { ExperienceFormState, FieldErrorMap } from '../types/form'

// S-07 날짜·종류·한 일·결과물 링크 입력칸. 입력하면 그 칸의 오류 문구를 지우도록 clear 를 보낸다.
interface Props {
  errors: FieldErrorMap
}

defineProps<Props>()
defineEmits<{ (e: 'clear', field: keyof FieldErrorMap): void }>()
const form = defineModel<ExperienceFormState>({ required: true })
</script>

<template>
  <div class="flex flex-col gap-4.5">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <BaseInput
        v-model="form.doneDate"
        label="날짜"
        type="date"
        required
        :error="errors.doneDate"
        @input="$emit('clear', 'doneDate')"
      />
      <BaseSelect
        v-model="form.type"
        label="종류"
        required
        :error="errors.type"
        @change="$emit('clear', 'type')"
      >
        <option value="" disabled>선택</option>
        <option v-for="t in EXPERIENCE_TYPES" :key="t.value" :value="t.value">
          {{ t.label }}
        </option>
      </BaseSelect>
    </div>

    <BaseTextarea
      v-model="form.task"
      label="한 일"
      rows="5"
      required
      placeholder="오늘 한 일을 적어 주세요 (여러 줄)"
      hint="무엇을 어떻게 했는지 내가 한 일을 적어요."
      :error="errors.task"
      @input="$emit('clear', 'task')"
    />

    <BaseInput
      v-model="form.outputLink"
      label="결과물 링크 (선택)"
      type="url"
      inputmode="url"
      placeholder="https://"
      hint="저장소·문서·발표 자료 주소를 넣을 수 있어요."
      :error="errors.outputLink"
      @input="$emit('clear', 'outputLink')"
    />
  </div>
</template>
