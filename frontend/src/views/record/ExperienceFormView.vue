<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import LoadError from '@/components/record/LoadError.vue'
import CheckinModal from '@/features/experience/components/CheckinModal.vue'
import CompetencyTagEditor from '@/features/experience/components/CompetencyTagEditor.vue'
import ExperienceFormActions from '@/features/experience/components/ExperienceFormActions.vue'
import ExperienceFormError from '@/features/experience/components/ExperienceFormError.vue'
import ExperienceFormFields from '@/features/experience/components/ExperienceFormFields.vue'
import ExperienceLeaveConfirm from '@/features/experience/components/ExperienceLeaveConfirm.vue'
import ExperiencePrefillNotice from '@/features/experience/components/ExperiencePrefillNotice.vue'
import ExperienceStepHeader from '@/features/experience/components/ExperienceStepHeader.vue'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { EXPERIENCE_STEPS } from '@/features/experience/experienceSteps'
import { useExperienceForm } from '@/features/experience/composables/useExperienceForm'

// S-07 경험 기록 작성·수정. 상태와 저장은 useExperienceForm, 입력칸은 features/experience/components 가 맡는다.
const router = useRouter()
const formRef = ref<HTMLFormElement | null>(null)
const tagEditor = ref<InstanceType<typeof CompetencyTagEditor> | null>(null)

// 오류가 생기면 첫 오류 칸으로(스크롤 + 초점), 태그 영역 오류면 역량 검색칸으로 포커스를 옮긴다.
// 태그 영역은 그 아래 체크아웃 칸보다 위라서, 위쪽 칸에 오류가 없으면 체크아웃보다 먼저 고른다.
async function onInvalid() {
  await nextTick() // 오류가 있는 단계가 보인 뒤라야 초점을 받는다
  const errors = Object.entries(state.fieldErrors.value).filter(([, message]) => message)
  if (errors.length && errors.every(([field]) => field === 'competencies'))
    tagEditor.value?.focusSearch()
  else await focusFirstInvalid(formRef.value)
}

const state = useExperienceForm(onInvalid)
const {
  form,
  isEdit,
  loading,
  loadError,
  submitting,
  fieldErrors,
  formError,
  formRequestId,
  leaveOpen,
  editId,
  prefillNotice,
  experimentJobId,
  step,
  isLastStep,
  draftSavedAt,
} = state

const { open: checkoutOpen, saved: savedRecord, returning, onSaved } = state.checkout

// AI 역량 추천: 저장된 기록(수정 화면)은 서버가 읽고, 새 기록은 지금 입력한 종류·제목·한 일을 보낸다.
const skillDraft = computed(() => ({
  type: form.type,
  text: [form.title, form.task].filter((t) => t.trim() !== '').join('\n'),
}))
const savedExperienceId = computed(() => {
  const id = Number(editId.value)
  return editId.value !== null && Number.isInteger(id) ? id : null
})
</script>

<template>
  <div class="mx-auto flex w-full max-w-190 flex-col gap-6">
    <BasePageHeader :title="isEdit ? '경험 기록 수정' : '새 경험 기록'" />

    <DraftNotice v-if="state.draftRestored.value && !savedRecord" @discard="state.discardDraft" />
    <ExperiencePrefillNotice v-if="prefillNotice" :notice="prefillNotice" />
    <DraftSavedStatus :saved-at="draftSavedAt" />

    <BaseSkeletonArea v-if="loading">
      <BaseSkeleton shape="block" size-class="h-227 md:h-181.5" />
    </BaseSkeletonArea>

    <LoadError
      v-else-if="loadError"
      :message="loadError.status === 404 ? '기록을 찾을 수 없어요.' : loadError.message"
      :request-id="loadError.requestId"
    >
      <BaseButton v-if="loadError.status !== 404" variant="secondary" @click="state.init">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'ExperienceList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <!-- 단계는 숨기기만 한다(v-show). 오가도 입력값·AI 추천이 그대로 남는다 -->
    <form
      v-else
      ref="formRef"
      class="flex flex-col gap-5.5 rounded-lg border border-line-card bg-white p-6 max-md:p-4.5"
      novalidate
      @submit.prevent="state.onSubmit"
    >
      <ExperienceStepHeader :steps="EXPERIENCE_STEPS" :current="step" />
      <ExperienceFormError v-if="formError" :message="formError" :request-id="formRequestId" />

      <ExperienceFormFields
        v-show="step === 1"
        v-model="form"
        :errors="fieldErrors"
        :is-title-required="!isEdit"
        @clear="state.clearError"
        @blur="state.validateField"
      />
      <CompetencyTagEditor
        v-show="step === 2"
        ref="tagEditor"
        v-model="form.competencies"
        :experience-id="savedExperienceId"
        :draft="skillDraft"
        :job-role-id="experimentJobId"
        :error="fieldErrors.competencies"
        @change="state.clearError('competencies')"
      />

      <p
        v-if="isEdit && isLastStep"
        class="rounded-row border border-notice-line bg-warning-50 p-3.5 text-sm text-warning-600"
      >
        저장하면 이 기록으로 만든 분석이 오래된 것으로 바뀌어요.
      </p>
      <p v-if="returning" class="text-sm text-ink-soft" role="status">
        새 기록을 전후 비교에 반영하는 중이에요.
      </p>
      <ExperienceFormActions
        :is-first="step === 1"
        :is-last="isLastStep"
        :submitting="submitting"
        :saved="savedRecord !== null"
        @cancel="state.onCancel"
        @prev="state.prevStep"
      />
    </form>

    <!-- 새 경험을 저장한 뒤의 1분 체크아웃. 닫아도 경험은 저장돼 있어 상세로 간다 -->
    <CheckinModal
      v-if="!isEdit"
      v-model="checkoutOpen"
      is-after-save
      :experience-id="savedRecord?.id ?? 0"
      :done-date="savedRecord?.doneDate"
      :job-role-id="savedRecord?.jobRoleId"
      @saved="onSaved"
    />

    <ExperienceLeaveConfirm v-model="leaveOpen" @confirm="state.confirmLeave" />
  </div>
</template>
