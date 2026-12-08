<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { JobRole } from '@/types/jobRole'
import { useChallengeCreateForm } from '../composables/useChallengeCreateForm'

// A-03 새 챌린지 등록 폼. 입력·검사·저장은 useChallengeCreateForm 이 맡는다. reloadItems 는 등록이 끝난 뒤 목록을 다시 읽는다.
// 이미지는 왼쪽 미리보기 칸(160×100)과 오른쪽 "파일 고르기" 버튼·안내·오류 줄이다.
interface Props {
  jobRoles: JobRole[]
  reloadItems: () => Promise<void>
}

const { reloadItems } = defineProps<Props>()
const { form, errors, formError, submitting, preview, fileInput, onImage, clearImage, submit } =
  useChallengeCreateForm(reloadItems)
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

      <div class="flex flex-col gap-1">
        <span class="text-sm font-semibold text-text">이미지</span>
        <div class="flex flex-wrap items-start gap-4">
          <div
            class="flex h-25 w-40 flex-none items-center justify-center overflow-hidden rounded-md bg-primary-50 text-xs font-semibold text-primary-600"
          >
            <img
              v-if="preview"
              class="size-full object-cover"
              :src="preview"
              alt="고른 이미지 미리보기"
            />
            <span v-else>미리보기</span>
          </div>
          <div class="flex min-w-0 flex-1 flex-col items-start gap-2">
            <input
              ref="fileInput"
              class="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="챌린지 이미지 파일"
              :aria-invalid="errors.image ? 'true' : undefined"
              aria-describedby="challenge-image-hint"
              @change="onImage"
            />
            <div class="flex gap-2">
              <BaseButton variant="secondary" size="sm" @click="fileInput?.click()">
                파일 고르기
              </BaseButton>
              <BaseButton v-if="preview" variant="ghost" size="sm" @click="clearImage">
                이미지 빼기
              </BaseButton>
            </div>
            <p id="challenge-image-hint" class="text-xs text-text-muted">
              jpg·png·webp, 5MB 이하 · 고르는 즉시 형식·크기를 검사해요
            </p>
            <p v-if="errors.image" class="text-xs text-danger-600" role="alert">
              {{ errors.image }}
            </p>
          </div>
        </div>
      </div>

      <p v-if="formError" class="text-sm text-danger-ink" role="alert">{{ formError }}</p>
      <div class="flex justify-end">
        <BaseButton type="submit" :loading="submitting" loading-text="등록 중…">등록</BaseButton>
      </div>
    </form>
  </BaseCard>
</template>
