<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseStickyActions from '@/components/common/BaseStickyActions.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import LoadError from '@/components/record/LoadError.vue'
import CompetencyTagEditor from '@/features/experience/components/CompetencyTagEditor.vue'
import GithubConnectHint from '@/features/experience/components/GithubConnectHint.vue'
import ExperienceFormFields from '@/features/experience/components/ExperienceFormFields.vue'
import ExperienceLevelGuide from '@/features/experience/components/ExperienceLevelGuide.vue'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useExperienceForm } from '@/features/experience/composables/useExperienceForm'

// S-07 경험 기록 작성·수정. 상태와 저장은 useExperienceForm, 입력칸은 features/experience/components 가 맡는다.
const router = useRouter()
const formRef = ref<HTMLFormElement | null>(null)
const tagEditor = ref<InstanceType<typeof CompetencyTagEditor> | null>(null)

// 오류가 생기면 첫 오류 칸으로(스크롤 + 초점), 태그 영역 오류면 역량 검색칸으로 포커스를 옮긴다.
async function onInvalid() {
  const isFocused = await focusFirstInvalid(formRef.value)
  if (!isFocused && state.fieldErrors.value.competencies) tagEditor.value?.focusSearch()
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
} = state

const PREFILL_NOTICES = {
  filled:
    '실험 내용으로 한 일과 날짜를 채웠어요. 내용을 확인하고 고친 뒤 역량 태그를 골라 저장해 주세요.',
  failed: '실험 내용을 불러오지 못해서 빈 양식으로 열었어요. 직접 적어 주세요.',
  missing: '이 실험을 찾을 수 없어서 빈 양식으로 열었어요. 직접 적어 주세요.',
} as const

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
  <div class="flex flex-col gap-6">
    <BasePageHeader
      :eyebrow="isEdit ? '수정' : '새 기록'"
      :title="isEdit ? '경험 기록 수정' : '경험 기록 작성'"
      description="날짜, 역량 태그와 함께 한 일을 남겨요."
    />

    <DraftNotice v-if="state.draftRestored.value" @discard="state.discardDraft" />
    <p
      v-if="prefillNotice"
      class="m-0 rounded-row bg-chip-neutral px-4 py-3 text-sm text-ink-soft"
      role="status"
    >
      {{ PREFILL_NOTICES[prefillNotice] }}
    </p>
    <DraftSavedStatus class="self-end" :saved-at="state.draftSavedAt.value" />

    <div v-if="loading" class="flex justify-center p-10"><BaseSpinner size="lg" /></div>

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

    <div v-else class="flex flex-col items-start gap-6 lg:flex-row">
      <form
        ref="formRef"
        class="flex w-full min-w-0 flex-1 flex-col gap-4.5 rounded-lg border border-line-card bg-white p-6 lg:max-w-190"
        novalidate
        @submit.prevent="state.onSubmit"
      >
        <div
          v-if="formError"
          class="rounded-row border border-danger-line p-3.5 text-sm text-danger-ink"
          role="alert"
        >
          <p>{{ formError }}</p>
          <p v-if="formRequestId" class="text-xs">문의 번호 {{ formRequestId }}</p>
        </div>

        <ExperienceFormFields
          v-model="form"
          :errors="fieldErrors"
          @clear="state.clearError"
          @blur="state.validateField"
        />
        <GithubConnectHint />

        <CompetencyTagEditor
          ref="tagEditor"
          v-model="form.competencies"
          :experience-id="savedExperienceId"
          :draft="skillDraft"
          :job-role-id="experimentJobId"
          :error="fieldErrors.competencies"
          @change="state.clearError('competencies')"
        />

        <p
          v-if="isEdit"
          class="rounded-row border border-notice-line bg-warning-50 p-3.5 text-sm text-warning-600"
        >
          저장하면 이 기록으로 만든 분석이 오래된 것으로 바뀌어요.
        </p>

        <BaseStickyActions>
          <BaseButton variant="secondary" :disabled="submitting" @click="state.onCancel">
            취소
          </BaseButton>
          <BaseButton type="submit" :loading="submitting" loading-text="저장 중…"
            >저장하기</BaseButton
          >
        </BaseStickyActions>
      </form>
      <ExperienceLevelGuide />
    </div>

    <BaseConfirm
      v-model="leaveOpen"
      title="작성 중인 내용이 사라져요"
      message="나가면 지금까지 쓴 내용이 저장되지 않아요."
      confirm-label="나가기"
      cancel-label="계속 쓰기"
      danger
      @confirm="state.confirmLeave"
    />
  </div>
</template>
