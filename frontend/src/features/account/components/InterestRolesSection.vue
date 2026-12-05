<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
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
    <label
      v-for="role in roles"
      :key="role.id"
      class="flex items-center gap-2 text-body-sm text-ink"
    >
      <input v-model="selected" class="size-4.5" type="checkbox" :value="role.id" />
      {{ role.name }}
    </label>
    <div><BaseButton type="submit" :disabled="!loaded">저장</BaseButton></div>
  </BaseCard>
</template>
