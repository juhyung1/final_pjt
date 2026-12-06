<script setup lang="ts">
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'

// 공고 검색 조건의 체크 칸. 꺼 둔(disabled) 칸은 BaseCheckbox 가 글자와 칸을 흐리게 보여 준다.
interface Props {
  label: string
  disabled?: boolean
}

const { label, disabled = false } = defineProps<Props>()
const checked = defineModel<boolean>({ default: false })
</script>

<template>
  <BaseCheckbox v-model="checked" :label="label" :disabled="disabled" class="min-h-8" />
</template>
