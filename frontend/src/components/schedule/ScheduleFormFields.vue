<script setup lang="ts">
import { computed } from 'vue'
import {
  SCHEDULE_DATE_MAX,
  SCHEDULE_DATE_MIN,
  SCHEDULE_MEMO_MAX,
  SCHEDULE_TITLE_MAX,
  SCHEDULE_TYPES,
  postingChoiceLabel,
} from '@/api/schedules'
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseDatePresets from '@/components/common/BaseDatePresets.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { PostingChoice, ScheduleForm } from '@/types/schedule'
import { submitOnShortcut } from '@/utils/formShortcut'

// S-34 일정 입력창의 칸들(종류·제목·날짜·시각·연결할 공고·메모). 값은 v-model 로 부모(ScheduleFormModal)의 form 을 그대로 고친다.
interface Props {
  choices?: PostingChoice[]
  choicesLoading?: boolean
  choicesFailed?: boolean
  saving?: boolean
  fieldErrors?: Record<string, string>
}

const {
  choices = [],
  choicesLoading = false,
  choicesFailed = false,
  saving = false,
  fieldErrors = {},
} = defineProps<Props>()
const emit = defineEmits<{ (e: 'edit', field: string): void; (e: 'blur', field: string): void }>()
const form = defineModel<ScheduleForm>({ required: true })

const titleCount = computed(() => form.value.title.trim().length)
const postingHint = computed(() => {
  if (choicesLoading) return '공고 목록을 불러오는 중이에요.'
  if (choicesFailed)
    return '공고 목록을 불러오지 못했어요. 공고를 연결하지 않아도 저장할 수 있어요.'
  if (choices.length === 0) return '관심 공고나 지원 현황에 담은 공고를 연결할 수 있어요.'
  return '관심 공고와 지원 현황의 공고 중에서 골라요.'
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <BaseSelect
      v-model="form.type"
      label="종류"
      required
      :error="fieldErrors.type"
      :disabled="saving"
      @change="emit('edit', 'type')"
      @blur="emit('blur', 'type')"
    >
      <option value="" disabled>종류를 골라 주세요</option>
      <option v-for="t in SCHEDULE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option>
    </BaseSelect>

    <BaseInput
      v-model="form.title"
      label="제목"
      required
      :maxlength="SCHEDULE_TITLE_MAX"
      :hint="`${titleCount} / ${SCHEDULE_TITLE_MAX}자`"
      :error="fieldErrors.title"
      :disabled="saving"
      @input="emit('edit', 'title')"
      @blur="emit('blur', 'title')"
    />

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <BaseDateInput
        v-model="form.scheduleDate"
        label="날짜"
        required
        :min="SCHEDULE_DATE_MIN"
        :max="SCHEDULE_DATE_MAX"
        :error="fieldErrors.scheduleDate"
        :disabled="saving"
        @input="emit('edit', 'scheduleDate')"
        @blur="emit('blur', 'scheduleDate')"
      />
      <BaseInput
        v-model="form.scheduleTime"
        label="시각 (선택)"
        type="time"
        hint="비워 두면 '시각 미정'이에요."
        :error="fieldErrors.scheduleTime"
        :disabled="saving"
        @input="emit('edit', 'scheduleTime')"
        @blur="emit('blur', 'scheduleTime')"
      />
    </div>
    <BaseDatePresets
      kind="single"
      label="날짜 빠른 선택"
      :disabled="saving"
      @pick="
        (date) => {
          form.scheduleDate = date
          emit('edit', 'scheduleDate')
        }
      "
    />

    <BaseSelect
      v-model="form.postingId"
      label="연결할 공고 (선택)"
      :hint="postingHint"
      :error="fieldErrors.postingId"
      :disabled="saving"
      @change="emit('edit', 'postingId')"
    >
      <option value="">연결 안 함</option>
      <option v-for="c in choices" :key="c.postingId" :value="String(c.postingId)">
        {{ postingChoiceLabel(c) }}
      </option>
    </BaseSelect>

    <BaseTextarea
      v-model="form.memo"
      label="메모 (선택)"
      rows="4"
      :maxlength="SCHEDULE_MEMO_MAX"
      :counter="SCHEDULE_MEMO_MAX"
      :error="fieldErrors.memo"
      :disabled="saving"
      @input="emit('edit', 'memo')"
      @blur="emit('blur', 'memo')"
      @keydown="submitOnShortcut"
    />
  </div>
</template>
