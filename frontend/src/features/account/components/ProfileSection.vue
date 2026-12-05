<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { ProfileForm } from '@/types/user'
import ProfileFields from './ProfileFields.vue'

// 마이페이지 "실험 제약". 불러오기 전에는 저장할 수 없다.
interface Props {
  loaded: boolean
  legacyGoal: string
}

const { loaded, legacyGoal } = defineProps<Props>()
const profile = defineModel<ProfileForm>({ required: true })
defineEmits<{ (e: 'save'): void }>()
</script>

<template>
  <BaseCard title="실험 제약" as="form" @submit.prevent="$emit('save')">
    <ProfileFields v-model="profile" :legacy-goal="legacyGoal" />
    <div><BaseButton type="submit" :disabled="!loaded">저장</BaseButton></div>
  </BaseCard>
</template>
