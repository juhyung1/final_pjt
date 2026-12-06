<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { JobRole } from '@/types/jobRole'
import { useChallengeCreateForm } from '../composables/useChallengeCreateForm'

// A-03 새 챌린지 등록 폼. 입력·검사·저장은 useChallengeCreateForm 이 맡는다. reloadItems 는 등록이 끝난 뒤 목록을 다시 읽는다.
interface Props {
  jobRoles: JobRole[]
  reloadItems: () => Promise<void>
}

const { reloadItems } = defineProps<Props>()
const { form, errors, formError, submitting, preview, fileInput, onImage, clearImage, submit } =
  useChallengeCreateForm(reloadItems)
</script>

<template>
  <BaseCard as="section" aria-labelledby="challenge-form-title">
    <template #header>
      <h2 id="challenge-form-title" class="font-heading text-md font-bold text-ink">새 챌린지</h2>
    </template>
    <form class="flex flex-col gap-3" novalidate @submit.prevent="submit">
      <BaseInput v-model="form.title" label="제목" :error="errors.title" maxlength="255" required />
      <BaseTextarea
        v-model="form.description"
        label="설명"
        :error="errors.description"
        hint="2,000자 이하"
        rows="4"
      />
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BaseSelect v-model="form.jobRoleId" label="직무" :error="errors.jobRoleId" required>
          <option value="" disabled>직무 선택</option>
          <option v-for="r in jobRoles" :key="r.id" :value="r.id">{{ r.name }}</option>
        </BaseSelect>
        <BaseInput
          v-model="form.targetCount"
          type="number"
          label="목표 횟수"
          :error="errors.targetCount"
          min="1"
          max="365"
          required
        />
      </div>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
      </div>

      <div class="flex flex-col gap-1">
        <label class="text-sm font-medium" for="challenge-image">이미지</label>
        <input
          id="challenge-image"
          ref="fileInput"
          class="text-sm"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          :aria-invalid="errors.image ? 'true' : undefined"
          aria-describedby="challenge-image-hint"
          @change="onImage"
        />
        <p id="challenge-image-hint" class="text-sm text-ink-muted">
          jpg·png·webp, 5MB 이하 (선택)
        </p>
        <p v-if="errors.image" class="text-sm text-danger-ink" role="alert">{{ errors.image }}</p>
        <div v-if="preview" class="flex items-end gap-3">
          <img
            class="max-h-40 max-w-60 rounded-row object-cover"
            :src="preview"
            alt="고른 이미지 미리보기"
          />
          <BaseButton variant="ghost" size="sm" @click="clearImage">이미지 빼기</BaseButton>
        </div>
      </div>

      <p v-if="formError" class="text-sm text-danger-ink" role="alert">{{ formError }}</p>
      <div class="flex justify-end">
        <BaseButton type="submit" :loading="submitting">등록</BaseButton>
      </div>
    </form>
  </BaseCard>
</template>
