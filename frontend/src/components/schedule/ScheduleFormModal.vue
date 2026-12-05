<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import {
  SCHEDULE_DATE_MAX,
  SCHEDULE_DATE_MIN,
  SCHEDULE_MEMO_MAX,
  SCHEDULE_TITLE_MAX,
  SCHEDULE_TYPES,
  emptyScheduleForm,
  formForOpen,
  postingChoiceLabel,
} from '@/api/schedules'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { PostingChoice, Schedule, ScheduleForm } from '@/types/schedule'

// S-34 일정 만들기·고치기 입력창 (JL20). 입력값은 이 안에서만 들고, 저장 버튼을 누르면 submit 으로 값을 부모에 넘긴다.
// 검사·요청·번호표는 부모(ScheduleView)가 scheduleFlows.ts 로 한다. 이 컴포넌트는 칸 그리기와 오류 문구 보이기만 한다.
// schedule 이 있으면 고치기, 없으면 새 일정(defaultDate 가 날짜 기본값)이다. 열릴 때마다 입력을 새로 채우되,
// 저장하다 실패해 남겨 둔 입력(draft)이 있으면 그것을 되돌린다(저장하는 동안 Esc·×로 닫았다가 실패해도 입력을 잃지 않게).
interface Props {
  schedule?: Schedule | null
  defaultDate?: string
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
}>()

const form = reactive<ScheduleForm>(emptyScheduleForm())

// 열릴 때마다 입력을 새로 채운다. 저장하다 실패해 남겨 둔 초안(draft)이 있으면 그것을 되돌린다.
watch(open, (isOpen) => {
  if (isOpen) {
    Object.assign(form, formForOpen({ schedule, defaultDate, draft }))
  }
})

const titleCount = computed(() => form.title.trim().length)
const memoCount = computed(() => form.memo.trim().length)
const postingHint = computed(() => {
  if (choicesLoading) return '공고 목록을 불러오는 중이에요.'
  if (choicesFailed)
    return '공고 목록을 불러오지 못했어요. 공고를 연결하지 않아도 저장할 수 있어요.'
  if (choices.length === 0) return '관심 공고나 지원 현황에 담은 공고를 연결할 수 있어요.'
  return '관심 공고와 지원 현황의 공고 중에서 골라요.'
})
</script>

<template>
  <BaseModal
    v-model="open"
    :title="schedule ? '일정 수정' : '일정 추가'"
    :close-on-backdrop="!saving"
  >
    <form
      id="schedule-form"
      class="flex flex-col gap-4"
      novalidate
      @submit.prevent="emit('submit', { ...form })"
    >
      <BaseSelect
        v-model="form.type"
        label="종류"
        required
        :error="fieldErrors.type"
        :disabled="saving"
        @change="emit('edit', 'type')"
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
      />

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BaseInput
          v-model="form.scheduleDate"
          label="날짜"
          type="date"
          required
          :min="SCHEDULE_DATE_MIN"
          :max="SCHEDULE_DATE_MAX"
          :error="fieldErrors.scheduleDate"
          :disabled="saving"
          @input="emit('edit', 'scheduleDate')"
        />
        <BaseInput
          v-model="form.scheduleTime"
          label="시각 (선택)"
          type="time"
          hint="비워 두면 '시각 미정'이에요."
          :error="fieldErrors.scheduleTime"
          :disabled="saving"
          @input="emit('edit', 'scheduleTime')"
        />
      </div>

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
        :hint="`${memoCount} / ${SCHEDULE_MEMO_MAX}자`"
        :error="fieldErrors.memo"
        :disabled="saving"
        @input="emit('edit', 'memo')"
      />

      <p
        v-if="saveError"
        class="rounded-row border border-danger-line bg-white px-4 py-3 text-body-sm text-danger-ink"
        role="alert"
      >
        {{ saveError }}
      </p>
    </form>

    <template #footer>
      <div class="ml-auto flex gap-2">
        <BaseButton variant="secondary" :disabled="saving" @click="open = false">취소</BaseButton>
        <BaseButton type="submit" form="schedule-form" :loading="saving">
          {{ schedule ? '저장' : '만들기' }}
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>
