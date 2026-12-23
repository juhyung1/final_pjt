<script setup lang="ts">
import { reactive, watch } from 'vue'
import { emptyScheduleForm, formForOpen } from '@/api/schedules'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import type { PostingChoice, Schedule, ScheduleForm } from '@/types/schedule'
import ScheduleFormFields from './ScheduleFormFields.vue'

// S-34 일정 만들기·고치기 입력창 (JL20). 입력값은 이 안에서만 들고, 저장 버튼을 누르면 submit 으로 값을 부모에 넘긴다.
// 검사·요청·번호표는 부모(ScheduleView)가 scheduleFlows.ts 로 한다. 이 컴포넌트는 칸 그리기와 오류 문구 보이기만 한다.
// schedule 이 있으면 고치기, 없으면 새 일정(defaultDate 가 날짜 기본값)이다. 열릴 때마다 입력을 새로 채우되,
// 저장하다 실패해 남겨 둔 입력(draft)이 있으면 그것을 되돌린다(저장하는 동안 Esc·×로 닫았다가 실패해도 입력을 잃지 않게).
interface Props {
  schedule?: Schedule | null
  defaultDate?: string
  /** 새 일정에 미리 고를 공고(지원 관리의 "+ 일정 추가") */
  defaultPostingId?: number | null
  /** 저장하다 실패해 남겨 둔 입력(같은 대상일 때만 부모가 넘긴다). 있으면 열 때 저장된 값·빈 칸 대신 이것을 채운다 */
  draft?: ScheduleForm | null
  /** 공고 연결 선택지(수정 중인 일정의 연결 공고가 빠졌으면 부모가 더해서 넘긴다) */
  choices?: PostingChoice[]
  choicesLoading?: boolean
  choicesFailed?: boolean
  saving?: boolean
  saveError?: string
  fieldErrors?: Record<string, string>
}

const {
  schedule = null,
  defaultDate = '',
  defaultPostingId = null,
  draft = null,
  choices = [],
  choicesLoading = false,
  choicesFailed = false,
  saving = false,
  saveError = '',
  fieldErrors = {},
} = defineProps<Props>()

const open = defineModel<boolean>({ default: false })
const emit = defineEmits<{
  (e: 'submit', form: ScheduleForm): void
  (e: 'edit', field: string): void
  (e: 'blur', field: string, form: ScheduleForm): void
}>()

const form = reactive<ScheduleForm>(emptyScheduleForm())

// 열릴 때마다 입력을 새로 채운다. 저장하다 실패해 남겨 둔 초안(draft)이 있으면 그것을 되돌린다.
watch(open, (isOpen) => {
  if (isOpen) {
    Object.assign(form, formForOpen({ schedule, defaultDate, draft }))
    if (!schedule && !draft && defaultPostingId) form.postingId = String(defaultPostingId)
  }
})
</script>

<template>
  <BaseModal v-model="open" :title="schedule ? '일정 수정' : '일정 추가'" :busy="saving">
    <form
      id="schedule-form"
      class="flex flex-col gap-4"
      novalidate
      @submit.prevent="emit('submit', { ...form })"
    >
      <ScheduleFormFields
        v-model="form"
        :choices="choices"
        :choices-loading="choicesLoading"
        :choices-failed="choicesFailed"
        :saving="saving"
        :field-errors="fieldErrors"
        @edit="emit('edit', $event)"
        @blur="emit('blur', $event, { ...form })"
      />

      <p
        v-if="saveError"
        class="rounded-row border border-danger-line bg-white px-4 py-3 text-sm text-danger-ink"
        role="alert"
      >
        {{ saveError }}
      </p>
    </form>

    <template #footer>
      <div class="ml-auto flex gap-2">
        <BaseButton variant="secondary" :disabled="saving" @click="open = false">취소</BaseButton>
        <BaseButton type="submit" form="schedule-form" :loading="saving" loading-text="저장 중…">
          {{ schedule ? '저장' : '만들기' }}
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>
