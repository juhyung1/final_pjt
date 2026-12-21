<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { AdminPostingForm } from '@/types/admin'
import type { JobRole } from '@/types/jobRole'

// A-01 공고 등록·수정 입력창(너비 720). 제목·회사 / 직무·게시일·마감일·용도 / 상시 채용 / 경력 조건·원문 링크 / 본문 순서다.
// 필수: 제목·회사·직무·원문 링크·본문, 마감일(상시 채용이 아니면). 게시일은 선택이다.
// 저장 중에는 ×·Esc·바깥 클릭으로 닫지 못하게 부모(useAdminPostings.setModalOpen)가 막는다. 입력한 뒤 닫으려 하면 BaseModal 이 한 번 묻는다.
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
    size="wide"
    :busy="isSaving"
    @update:model-value="$emit('update:open', $event)"
  >
    <form class="flex flex-col gap-4" novalidate @submit.prevent="$emit('save')">
      <p v-if="formError" class="text-danger-ink" role="alert">{{ formError }}</p>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BaseInput
          v-model="form.title"
          label="제목"
          required
          placeholder="공고 제목"
          maxlength="255"
          :error="errors.title"
        />
        <BaseInput
          v-model="form.company"
          label="회사"
          required
          placeholder="회사명"
          maxlength="255"
          :error="errors.company"
        />
      </div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
        <BaseSelect v-model="form.jobRoleId" label="직무" required :error="errors.jobRoleId">
          <option value="">선택</option>
          <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
        </BaseSelect>
        <BaseInput
          v-model="form.publishedAt"
          label="게시일"
          type="date"
          :error="errors.publishedAt"
        />
        <BaseInput
          v-model="form.expiresAt"
          label="마감일"
          type="date"
          :required="!form.alwaysOpen"
          :disabled="form.alwaysOpen"
          :error="errors.expiresAt"
        />
        <BaseSelect v-model="form.evalSplit" label="용도" required>
          <option value="NONE">미지정</option>
          <option value="TUNE">조정용</option>
          <option value="EVAL">평가용</option>
        </BaseSelect>
      </div>
      <BaseCheckbox v-model="form.alwaysOpen" label="상시 채용 (마감일 없이 저장해요)" />
      <p v-if="rolesError" class="text-danger-ink">
        {{ rolesError }}
        <BaseTextButton @click="$emit('reload-roles')">다시 시도</BaseTextButton>
      </p>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <BaseSelect v-model="form.careerCondition" label="경력 조건" required>
          <option value="ANY">무관</option>
          <option value="NEWCOMER">신입</option>
          <option value="EXPERIENCED">경력</option>
        </BaseSelect>
        <div class="sm:col-span-3">
          <BaseInput
            v-model="form.sourceUrl"
            label="원문 링크"
            type="url"
            inputmode="url"
            autocapitalize="none"
            required
            placeholder="https://"
            maxlength="2048"
            :error="errors.sourceUrl"
          />
        </div>
      </div>
      <BaseTextarea
        v-model="form.body"
        label="본문"
        required
        rows="4"
        placeholder="공고 본문을 붙여 넣어 주세요"
        :error="errors.body"
      />
      <div class="flex justify-end gap-2">
        <BaseButton variant="secondary" :disabled="isSaving" @click="$emit('update:open', false)">
          취소
        </BaseButton>
        <BaseButton
          type="submit"
          :loading="isSaving"
          loading-text="저장 중…"
          :disabled="!roles.length"
          >{{ isEdit ? '저장' : '등록' }}</BaseButton
        >
      </div>
    </form>
  </BaseModal>
</template>
