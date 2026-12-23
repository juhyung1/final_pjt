<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { ProfileForm } from '@/types/user'
import ProfileFields from './ProfileFields.vue'

// S-02 3단계 "내 상황"(선택). 실험을 내 시간에 맞게 제안하려고 묻는다. 건너뛰어도 가입은 끝나 있다.
interface Props {
  submitting: boolean
  formError: string
}

defineProps<Props>()
const profile = defineModel<ProfileForm>({ required: true })
defineEmits<{ (e: 'save'): void; (e: 'skip'): void }>()
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="$emit('save')">
    <div class="flex items-center gap-2">
      <h2 data-step-heading tabindex="-1" class="font-heading text-title-sm text-ink outline-none">
        3단계 · 내 상황
      </h2>
      <BaseChip tone="neutral" shape="pill">선택</BaseChip>
    </div>
    <p class="text-label text-ink-soft">
      실험을 내 시간에 맞게 제안하려고 물어봐요. 나중에 마이페이지에서 고칠 수 있어요.
    </p>
    <div class="grid gap-4 sm:grid-cols-2"><ProfileFields v-model="profile" unit-in-label /></div>
    <p v-if="formError" class="text-label text-danger-600" role="alert">{{ formError }}</p>
    <div class="flex justify-end gap-2">
      <BaseButton variant="secondary" :disabled="submitting" @click="$emit('skip')">
        건너뛰기
      </BaseButton>
      <BaseButton type="submit" :loading="submitting" loading-text="저장 중…"
        >저장하고 시작</BaseButton
      >
    </div>
  </form>
</template>
