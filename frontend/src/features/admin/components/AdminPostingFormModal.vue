<script setup lang="ts">
import { computed } from 'vue'
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { extractDisabledReason } from '../adminPostingRules'
import type { AdminPostingForm, AdminPostingItem } from '@/types/admin'
import type { JobRole } from '@/types/jobRole'

// A-01 공고 등록·수정 입력창(너비 720). 제목·회사 / 직무·게시일·마감일·용도 / 상시 채용 / 경력 조건·원문 링크 / 본문 순서다.
// 필수: 제목·회사·직무·원문 링크·본문, 마감일(상시 채용이 아니면). 게시일은 선택이다.
// 저장 중에는 ×·Esc·바깥 클릭으로 닫지 못하게 부모(useAdminPostings.setModalOpen)가 막는다. 입력한 뒤 닫으려 하면 BaseModal 이 한 번 묻는다.
interface Props {
  open: boolean
  /** 고치는 공고. 새로 등록할 때는 null */
  item: AdminPostingItem | null
  /** 창을 연 뒤 값을 고쳤는지 */
  isChanged: boolean
  aiBusy: boolean
  isSaving: boolean
  roles: JobRole[]
  rolesError: string
  formError: string
  errors: Record<string, string>
}

const { item, isChanged, aiBusy, isSaving } = defineProps<Props>()
const form = defineModel<AdminPostingForm>('form', { required: true })
defineEmits<{
  (e: 'update:open', open: boolean): void
  (e: 'save'): void
  (e: 'reload-roles'): void
  (e: 'delete'): void
  (e: 'extract'): void
}>()

// 이미 추출한 공고만 여기서 다시 추출한다(추출 전·실패는 목록의 버튼).
const canExtractAgain = computed(
  () => item?.extractStatus === 'SUCCEEDED' && !extractDisabledReason(item.evalSplit),
)
</script>

<template>
  <BaseModal
    :model-value="open"
    :title="item ? '공고 수정' : '공고 등록'"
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
        <BaseDateInput v-model="form.publishedAt" label="게시일" :error="errors.publishedAt" />
        <BaseDateInput
          v-model="form.expiresAt"
          label="마감일"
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
      <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
        <template v-if="item">
          <BaseTextButton tone="danger" :disabled="isSaving" @click="$emit('delete')">
            삭제
          </BaseTextButton>
          <BaseTextButton
            v-if="canExtractAgain"
            tone="muted"
            :disabled="isSaving || aiBusy || isChanged"
            @click="$emit('extract')"
          >
            다시 추출
          </BaseTextButton>
          <span v-if="canExtractAgain && isChanged" class="text-xs text-text-muted">
            고친 내용을 저장한 뒤 다시 추출할 수 있어요
          </span>
        </template>
        <div class="ml-auto flex gap-2">
          <BaseButton variant="secondary" :disabled="isSaving" @click="$emit('update:open', false)">
            취소
          </BaseButton>
          <BaseButton
            type="submit"
            :loading="isSaving"
            loading-text="저장 중…"
            :disabled="!roles.length"
            >{{ item ? '저장' : '등록' }}</BaseButton
          >
        </div>
      </div>
    </form>
  </BaseModal>
</template>
