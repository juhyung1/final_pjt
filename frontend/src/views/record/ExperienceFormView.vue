<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseStickyActions from '@/components/common/BaseStickyActions.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import LoadError from '@/components/record/LoadError.vue'
import CompetencyTagEditor from '@/features/experience/components/CompetencyTagEditor.vue'
import GithubConnectHint from '@/features/experience/components/GithubConnectHint.vue'
import ExperienceCheckoutSection from '@/features/experience/components/ExperienceCheckoutSection.vue'
import ExperienceFormError from '@/features/experience/components/ExperienceFormError.vue'
import ExperienceFormFields from '@/features/experience/components/ExperienceFormFields.vue'
import ExperienceLeaveConfirm from '@/features/experience/components/ExperienceLeaveConfirm.vue'
import ExperienceLevelGuide from '@/features/experience/components/ExperienceLevelGuide.vue'
import ExperiencePrefillNotice from '@/features/experience/components/ExperiencePrefillNotice.vue'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useExperienceForm } from '@/features/experience/composables/useExperienceForm'

// S-07 경험 기록 작성·수정. 상태와 저장은 useExperienceForm, 입력칸은 features/experience/components 가 맡는다.
const router = useRouter()
const formRef = ref<HTMLFormElement | null>(null)
const tagEditor = ref<InstanceType<typeof CompetencyTagEditor> | null>(null)

// 오류가 생기면 첫 오류 칸으로(스크롤 + 초점), 태그 영역 오류면 역량 검색칸으로 포커스를 옮긴다.
// 태그 영역은 그 아래 체크아웃 칸보다 위라서, 위쪽 칸에 오류가 없으면 체크아웃보다 먼저 고른다.
async function onInvalid() {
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
} = state
const checkout = state.checkout
// 경험이 저장된 뒤(체크아웃만 실패)에는 임시저장이 없으므로 저장 시각과 복원 안내를 보이지 않는다
const isExperienceSaved = computed(() => checkout.savedId.value !== null)
const draftSavedAt = computed(() => (isExperienceSaved.value ? null : state.draftSavedAt.value))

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
    <BasePageHeader :title="isEdit ? '경험 기록 수정' : '새 경험 기록'" />

    <DraftNotice
      v-if="state.draftRestored.value && !isExperienceSaved"
      @discard="state.discardDraft"
    />
    <ExperiencePrefillNotice v-if="prefillNotice" :notice="prefillNotice" />
    <DraftSavedStatus :saved-at="draftSavedAt" />

    <BaseSkeletonArea v-if="loading" class="flex flex-col items-start gap-6 lg:flex-row">
      <BaseSkeleton
        shape="block"
        size-class="h-463 min-w-0 flex-none md:h-308 lg:max-w-190 lg:flex-1"
      />
      <BaseSkeleton shape="block" size-class="h-46.5 lg:w-92 lg:shrink-0" />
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

    <div v-else class="flex flex-col items-start gap-6 lg:flex-row">
      <form
        ref="formRef"
        class="flex w-full min-w-0 flex-1 flex-col gap-4.5 rounded-lg border border-line-card bg-white p-6 lg:max-w-190"
        novalidate
        @submit.prevent="state.onSubmit"
      >
        <ExperienceFormError v-if="formError" :message="formError" :request-id="formRequestId" />

        <ExperienceFormFields
          v-model="form"
          :errors="fieldErrors"
          :is-title-required="!isEdit"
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

        <ExperienceCheckoutSection v-if="!isEdit" :checkout="checkout" />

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

    <ExperienceLeaveConfirm
      v-model="leaveOpen"
      :is-experience-saved="isExperienceSaved"
      @confirm="state.confirmLeave"
    />
  </div>
</template>
