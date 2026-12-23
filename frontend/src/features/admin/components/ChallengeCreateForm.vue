<script setup lang="ts">
import { watch } from 'vue'
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import ChallengeImageField from '@/features/admin/components/ChallengeImageField.vue'
import type { JobRole } from '@/types/jobRole'
import { useChallengeCreateForm } from '../composables/useChallengeCreateForm'

// A-03 새 챌린지 등록 폼. 등록 창(BaseModal) 안에 들어간다. 입력·검사·저장은 useChallengeCreateForm 이 맡는다.
// 이미지 칸(파일 고르기·AI로 만들기)은 ChallengeImageField 가 그리고, 만드는 중에는 등록 버튼을 막는다.
interface Props {
  jobRoles: JobRole[]
}

defineProps<Props>()
const emit = defineEmits<{ (e: 'created'): void }>()
/** 저장 중에는 부모가 창을 닫지 못하게 막는다 */
const busy = defineModel<boolean>('busy', { default: false })
const { form, errors, formError, submitting, image, submit } = useChallengeCreateForm(() =>
  emit('created'),
)
// sync: 등록에 성공하면 이 폼이 곧바로 사라진다. 다음 차례로 미루면 '저장 끝'이 부모에 닿지 않아 다시 연 창이 닫히지 않는다.
watch(submitting, (value) => (busy.value = value), { flush: 'sync' })
const { error: imageErrorText, preview, isDrawn, status, isGenerating } = image
const { pick, clear, generate } = image
</script>

<template>
  <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
    <BaseInput
      v-model="form.title"
      label="제목"
      placeholder="예: 7일 연속 1분 체크아웃"
      :error="errors.title"
      maxlength="255"
      required
    />
    <BaseTextarea
      v-model="form.description"
      label="설명"
      placeholder="챌린지 설명"
      :error="errors.description"
      hint="2,000자 이하"
      rows="3"
    />
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <BaseSelect v-model="form.jobRoleId" label="직무" :error="errors.jobRoleId" required>
        <option value="" disabled>직무 선택</option>
        <option v-for="r in jobRoles" :key="r.id" :value="r.id">{{ r.name }}</option>
      </BaseSelect>
      <BaseDateInput v-model="form.startDate" label="시작일" :error="errors.startDate" required />
      <BaseDateInput
        v-model="form.endDate"
        label="종료일"
        :error="errors.endDate"
        :min="form.startDate || undefined"
        required
      />
      <BaseInput
        v-model="form.targetCount"
        type="number"
        inputmode="numeric"
        label="목표 횟수"
        :error="errors.targetCount"
        min="1"
        max="365"
        required
      />
    </div>

    <ChallengeImageField
      :preview="preview"
      :is-drawn="isDrawn"
      :error="imageErrorText"
      :status="status"
      :is-generating="isGenerating"
      :disabled="submitting"
      @pick="pick"
      @clear="clear"
      @generate="generate"
    />

    <p v-if="formError" class="text-sm text-danger-ink" role="alert">{{ formError }}</p>
    <div class="flex justify-end">
      <BaseButton
        type="submit"
        :loading="submitting"
        loading-text="등록 중…"
        :disabled="isGenerating"
      >
        등록
      </BaseButton>
    </div>
  </form>
</template>
