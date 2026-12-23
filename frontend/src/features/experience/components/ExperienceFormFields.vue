<script setup lang="ts">
import { ref } from 'vue'
import { EXPERIENCE_TYPES } from '@/api/experiences'
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import GithubLinkPicker from '@/components/github/GithubLinkPicker.vue'
import { AI_INPUT_NOTICE } from '@/utils/aiInputNotice'
import { submitOnShortcut } from '@/utils/formShortcut'
import { EXPERIENCE_MIN_DATE } from '@/utils/experiencePeriod'
import { EXPERIENCE_TASK_MAX, EXPERIENCE_TITLE_MAX } from '@/utils/experienceTitle'
import { seoulToday } from '@/api/challengeStreak'
import type { ExperienceFormState, FieldErrorMap } from '../types/form'

// S-07 1단계: 제목 → 기간·종류 → 한 일 → 결과물 링크 입력칸. 입력하면 그 칸의 오류 문구를 지우도록 clear 를 보낸다.
interface Props {
  errors: FieldErrorMap
  isTitleRequired?: boolean // 새 기록에서만 켠다
}

const { errors, isTitleRequired = false } = defineProps<Props>()
const emit = defineEmits<{
  (e: 'clear', field: keyof FieldErrorMap): void
  (e: 'blur', field: keyof FieldErrorMap): void
}>()
const form = defineModel<ExperienceFormState>({ required: true })
// 달력에서 고를 수 있는 날짜는 2000-01-01 ~ 오늘이다. 직접 친 값은 validateExperience 가 같은 범위로 다시 검사한다.
// 달력의 마지막 날도 서버 검사와 같은 서울 날짜다
const today = seoulToday()

const isPickerOpen = ref(false)
function pickLink(url: string) {
  form.value.outputLink = url
  isPickerOpen.value = false
  emit('clear', 'outputLink')
}
</script>

<template>
  <div class="flex flex-col gap-4.5">
    <BaseInput
      v-model="form.title"
      label="제목"
      :required="isTitleRequired"
      :maxlength="EXPERIENCE_TITLE_MAX"
      placeholder="예: 팀 프로젝트 로그인 API 구현"
      :error="errors.title"
      @input="$emit('clear', 'title')"
      @blur="$emit('blur', 'title')"
    />

    <div class="flex flex-col gap-2">
      <div class="grid grid-cols-1 items-start gap-3 sm:grid-cols-3">
        <BaseDateInput
          v-model="form.doneDate"
          label="시작일"
          :min="EXPERIENCE_MIN_DATE"
          :max="today"
          required
          :error="errors.doneDate"
          @input="$emit('clear', 'doneDate')"
          @blur="$emit('blur', 'doneDate')"
        />
        <BaseDateInput
          v-model="form.endDate"
          label="종료일 (선택)"
          :min="form.doneDate || EXPERIENCE_MIN_DATE"
          :max="today"
          :disabled="form.ongoing"
          :error="errors.endDate"
          @input="$emit('clear', 'endDate')"
          @blur="$emit('blur', 'endDate')"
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
      <BaseCheckbox
        v-model="form.ongoing"
        label="진행 중"
        @update:model-value="
          () => {
            form.endDate = ''
            $emit('clear', 'endDate')
          }
        "
      />
    </div>
    <BaseTextarea
      v-model="form.task"
      label="한 일"
      rows="3"
      class="min-h-24"
      required
      placeholder="이날 한 일을 적어 주세요."
      :counter="EXPERIENCE_TASK_MAX"
      :hint="AI_INPUT_NOTICE"
      :error="errors.task"
      @input="$emit('clear', 'task')"
      @blur="$emit('blur', 'task')"
      @keydown="submitOnShortcut"
    />

    <div class="flex flex-col gap-2">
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
      <BaseTextButton
        class="self-start"
        :aria-expanded="isPickerOpen"
        @click="isPickerOpen = !isPickerOpen"
      >
        {{ isPickerOpen ? '고르기 닫기' : '전에 붙인 링크에서 고르기' }}
      </BaseTextButton>
      <GithubLinkPicker v-if="isPickerOpen" @pick="pickLink" />
    </div>
  </div>
</template>
