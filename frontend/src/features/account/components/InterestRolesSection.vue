<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import type { JobRole } from '@/types/jobRole'

// 마이페이지 "관심 직무". 내 정보와 직무 목록을 둘 다 불러온 뒤에만 저장할 수 있다.
interface Props {
  roles: JobRole[]
  loaded: boolean
}

const { roles, loaded } = defineProps<Props>()
const selected = defineModel<number[]>({ required: true })
defineEmits<{ (e: 'save'): void }>()
</script>

<template>
  <BaseCard title="관심 직무" as="form" @submit.prevent="$emit('save')">
    <BaseCheckbox
      v-for="role in roles"
      :key="role.id"
      v-model="selected"
      :value="role.id"
      :label="role.name"
    />
    <div><BaseButton type="submit" :disabled="!loaded">저장</BaseButton></div>
  </BaseCard>
</template>
