<script setup lang="ts">
import BaseSelect from './BaseSelect.vue'

// 목록 화면의 직무 필터(12/24): 등록 공고·경험 목록·커뮤니티·운영 공고 관리가 같이 쓴다. 직무로 거르는 칸은 모두 이것을 쓴다.
// 값은 주소 쿼리와 같은 직무 id 문자열이고 '' 는 전체다. 한 화면에만 있는 항목(직무 무관)은 슬롯으로 맨 끝에 붙인다.
interface Props {
  roles: { id: number; name: string }[]
}

defineProps<Props>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <BaseSelect :model-value="model" label="직무" @update:model-value="model = String($event)">
    <option value="">전체</option>
    <option v-for="role in roles" :key="role.id" :value="String(role.id)">{{ role.name }}</option>
    <slot />
  </BaseSelect>
</template>
