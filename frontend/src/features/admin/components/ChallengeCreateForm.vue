<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import ChallengeImageField from '@/features/admin/components/ChallengeImageField.vue'
import type { JobRole } from '@/types/jobRole'
import { useChallengeCreateForm } from '../composables/useChallengeCreateForm'

// A-03 새 챌린지 등록 폼. 입력·검사·저장은 useChallengeCreateForm 이 맡는다. reloadItems 는 등록이 끝난 뒤 목록을 다시 읽는다.
// 이미지 칸(직접 올리기·AI로 만들기)은 ChallengeImageField 가 그리고, 만드는 중에는 등록 버튼을 막는다.
interface Props {
  jobRoles: JobRole[]
  reloadItems: () => Promise<void>
}

const { reloadItems } = defineProps<Props>()
const { form, errors, formError, submitting, image, submit } = useChallengeCreateForm(reloadItems)
const { mode: imageMode, error: imageErrorText, preview, status, isGenerating } = image
const { pick, clear, generate } = image
</script>

<template>
  <BaseCard as="section" gap="md" aria-labelledby="challenge-form-title">
    <template #header>
      <h2 id="challenge-form-title" class="font-heading text-title-sm text-ink">새 챌린지</h2>
    </template>
    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <BaseInput
        v-model="form.title"
        label="제목"
        placeholder="예: 7일 연속 1분 체크인"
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
        <BaseInput
          v-model="form.startDate"
          type="date"
          label="시작일"
          :error="errors.startDate"
          required
        />
        <BaseInput
          v-model="form.endDate"
          type="date"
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
        v-model:mode="imageMode"
        :preview="preview"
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
  </BaseCard>
</template>
