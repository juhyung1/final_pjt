<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { AdminPostingForm } from '@/types/admin'
import type { JobRole } from '@/types/jobRole'

// A-01 공고 등록·수정 입력창. 저장 중에는 ×·Esc 로 닫지 못하게 부모(useAdminPostings.setModalOpen)가 막는다.
interface Props {
  open: boolean
  isEdit: boolean
  isSaving: boolean
  roles: JobRole[]
  rolesError: string
  formError: string
  errors: Record<string, string>
}

defineProps<Props>()
const form = defineModel<AdminPostingForm>('form', { required: true })
defineEmits<{
  (e: 'update:open', open: boolean): void
  (e: 'save'): void
  (e: 'reload-roles'): void
}>()
</script>

<template>
  <BaseModal
    :model-value="open"
    :title="isEdit ? '공고 수정' : '공고 등록'"
    :close-on-backdrop="false"
    @update:model-value="$emit('update:open', $event)"
  >
    <form class="flex flex-col gap-4" @submit.prevent="$emit('save')">
      <p v-if="formError" class="text-danger-ink" role="alert">{{ formError }}</p>
      <BaseInput v-model="form.title" label="제목" required maxlength="255" :error="errors.title" />
      <BaseInput
        v-model="form.company"
        label="회사"
        required
        maxlength="255"
        :error="errors.company"
      />
      <BaseSelect v-model="form.jobRoleId" label="직무" required :error="errors.jobRoleId">
        <option value="">선택해 주세요</option>
        <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
      </BaseSelect>
      <p v-if="rolesError" class="text-danger-ink">
        {{ rolesError }}
        <BaseTextButton @click="$emit('reload-roles')">다시 시도</BaseTextButton>
      </p>
      <BaseSelect v-model="form.careerCondition" label="경력 조건" required>
        <option value="ANY">무관</option>
        <option value="NEWCOMER">신입</option>
        <option value="EXPERIENCED">경력</option>
      </BaseSelect>
      <BaseInput
        v-model="form.sourceUrl"
        label="원문 링크"
        type="url"
        maxlength="2048"
        :error="errors.sourceUrl"
      />
      <BaseTextarea v-model="form.body" label="본문" rows="8" :error="errors.body" />
      <BaseInput
        v-model="form.publishedAt"
        label="게시일"
        type="date"
        :error="errors.publishedAt"
      />
      <BaseInput v-model="form.expiresAt" label="마감일" type="date" :error="errors.expiresAt" />
      <BaseSelect v-model="form.evalSplit" label="공고 구분">
        <option value="NONE">미지정</option>
        <option value="TUNE">조정용</option>
        <option value="EVAL">평가용</option>
      </BaseSelect>
      <div class="flex flex-wrap gap-3">
        <BaseButton type="submit" :loading="isSaving" :disabled="!roles.length">저장</BaseButton>
        <BaseButton variant="secondary" :disabled="isSaving" @click="$emit('update:open', false)"
          >취소</BaseButton
        >
      </div>
    </form>
  </BaseModal>
</template>
