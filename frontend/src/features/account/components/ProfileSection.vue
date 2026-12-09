<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { ProfileForm } from '@/types/user'
import ProfileFields from './ProfileFields.vue'

// 마이페이지 "실험 제약"(Figma S-03): 제목 옆 "AI 실험 제안에 쓰여요" 칩, 2열 입력칸, 오른쪽 아래 저장. 불러오기 전에는 저장할 수 없다.
interface Props {
  loaded: boolean
  legacyGoal: string
  saved: boolean
  saving: boolean
}

defineProps<Props>()
const profile = defineModel<ProfileForm>({ required: true })
defineEmits<{ (e: 'save'): void }>()
</script>

<template>
  <BaseCard radius="lg" gap="md" as="form" @submit.prevent="$emit('save')">
    <template #header>
      <div class="flex items-center gap-2">
        <h2 class="font-heading text-title-card text-ink">실험 제약</h2>
        <BaseChip shape="pill">AI 실험 제안에 쓰여요</BaseChip>
      </div>
    </template>
    <div class="grid gap-4 sm:grid-cols-2">
      <ProfileFields v-model="profile" :legacy-goal="legacyGoal" />
    </div>
    <div class="flex items-center justify-end gap-3">
      <p v-if="saved" class="text-label font-bold text-success-600" role="status">저장했어요</p>
      <BaseButton
        type="submit"
        :disabled="!loaded"
        :loading="saving"
        loading-text="저장 중…"
        :success="saved"
        success-text="저장됨"
      >
        저장
      </BaseButton>
    </div>
  </BaseCard>
</template>
