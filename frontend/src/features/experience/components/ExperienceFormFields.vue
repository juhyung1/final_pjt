<script setup lang="ts">
import { EXPERIENCE_TYPES } from '@/api/experiences'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import { submitOnShortcut } from '@/utils/formShortcut'
import { EXPERIENCE_TITLE_MAX } from '@/utils/experienceTitle'
import type { ExperienceFormState, FieldErrorMap } from '../types/form'

// S-07 날짜·종류·제목·한 일·결과물 링크 입력칸. 입력하면 그 칸의 오류 문구를 지우도록 clear 를 보낸다.
interface Props {
  errors: FieldErrorMap
}

defineProps<Props>()
defineEmits<{
  (e: 'clear', field: keyof FieldErrorMap): void
  (e: 'blur', field: keyof FieldErrorMap): void
}>()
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
        @blur="$emit('blur', 'doneDate')"
      />
      <BaseSelect
        v-model="form.type"
        label="종류"
        required
        :error="errors.type"
        @change="$emit('clear', 'type')"
        @blur="$emit('blur', 'type')"
      >
        <option value="" disabled>선택</option>
        <option v-for="t in EXPERIENCE_TYPES" :key="t.value" :value="t.value">
          {{ t.label }}
        </option>
      </BaseSelect>
    </div>

    <!-- Figma S-07 에는 제목 칸이 없다(S-06·S-08 에는 제목이 있음). 임시로 한 일 위에 더했다. 서버는 아직 title 을 저장하지 않는다. -->
    <BaseInput
      v-model="form.title"
      label="제목 (선택)"
      :maxlength="EXPERIENCE_TITLE_MAX"
      placeholder="예: 팀 프로젝트 로그인 API 구현"
      :error="errors.title"
      @input="$emit('clear', 'title')"
      @blur="$emit('blur', 'title')"
    />

    <BaseTextarea
      v-model="form.task"
      label="한 일"
      rows="3"
      class="min-h-24"
      required
      placeholder="오늘 한 일을 적어 주세요 (여러 줄)"
      :error="errors.task"
      @input="$emit('clear', 'task')"
      @blur="$emit('blur', 'task')"
      @keydown="submitOnShortcut"
    />

    <BaseInput
      v-model="form.outputLink"
      label="결과물 링크 (선택)"
      type="url"
      inputmode="url"
      placeholder="https://"
      :error="errors.outputLink"
      @input="$emit('clear', 'outputLink')"
      @blur="$emit('blur', 'outputLink')"
    />
  </div>
</template>
