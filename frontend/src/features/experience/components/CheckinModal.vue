<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import type { Checkin } from '@/types/experience'
import { useCheckinForm } from '../composables/useCheckinForm'
import ExperienceCheckinFields from './ExperienceCheckinFields.vue'

// S-09 1분 체크아웃 모달. checkin 이 있으면 수정, 없으면 새로 작성한다.
interface Props {
  experienceId: number | string
  checkin?: Checkin | null
  isAfterSave?: boolean // 새 경험을 저장한 직후의 팝업: 취소 대신 "나중에 하기"
  doneDate?: string // 새 체크아웃의 날짜(없으면 오늘)
  jobRoleId?: number | null // 미리 골라 둘 관련 직무
}

const props = withDefaults(defineProps<Props>(), {
  checkin: null,
  isAfterSave: false,
  doneDate: undefined,
  jobRoleId: null,
})
const emit = defineEmits<{ (e: 'saved', createdId?: number): void }>()
const open = defineModel<boolean>({ default: false })
const modalRef = ref<InstanceType<typeof BaseModal> | null>(null)
const formRef = ref<HTMLFormElement | null>(null)

const {
  values,
  errors,
  error,
  saving,
  roles,
  rolesError,
  rolesLoading,
  loadRoles,
  clearError,
  save,
} = useCheckinForm(
  open,
  () => props,
  (createdId) => emit('saved', createdId),
  () => void focusFirstInvalid(formRef.value),
)

// 저장하는 동안에는 X·Esc 로도 닫히지 않는다. 닫히면 저장 결과(실패 안내)를 못 보고 지나간다.
function onModalUpdate(value: boolean) {
  if (!value && saving.value) return
  open.value = value
}
</script>

<template>
  <BaseModal
    ref="modalRef"
    :model-value="open"
    labelled-by="checkin-title"
    :busy="saving"
    @update:model-value="onModalUpdate"
  >
    <template #header>
      <h2 id="checkin-title" class="font-heading text-xl text-ink">1분 체크아웃</h2>
    </template>
    <p class="text-sm text-ink-soft">
      {{
        checkin
          ? '남긴 내용을 고쳐요. 날짜는 그대로예요.'
          : isAfterSave
            ? '경험을 저장했어요. 해 보니 어땠나요?'
            : '해 보니 어땠나요? 오늘 날짜로 저장돼요.'
      }}
    </p>
    <form
      id="checkin-form"
      ref="formRef"
      class="flex flex-col gap-4.5"
      novalidate
      @submit.prevent="save"
    >
      <ExperienceCheckinFields
        v-model="values"
        :errors="errors"
        :roles="roles"
        :roles-loading="rolesLoading"
        :roles-error="rolesError"
        @clear="clearError"
        @retry="loadRoles"
      />
      <p v-if="!isAfterSave" class="text-xs text-notice-ink">
        수정하거나 삭제하면 관련 분석을 다시 해야 해요.
      </p>
      <p v-if="error" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <BaseButton
        v-if="isAfterSave"
        variant="secondary"
        :disabled="saving"
        @click="modalRef?.requestClose()"
        >나중에 하기</BaseButton
      >
      <BaseButton v-else variant="secondary" :disabled="saving" @click="open = false"
        >취소</BaseButton
      >
      <BaseButton type="submit" form="checkin-form" :loading="saving" loading-text="저장 중…"
        >저장</BaseButton
      >
    </template>
  </BaseModal>
</template>
