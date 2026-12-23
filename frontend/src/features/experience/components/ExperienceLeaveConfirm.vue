<script setup lang="ts">
import BaseConfirm from '@/components/common/BaseConfirm.vue'

// 작성 중에 나가려 할 때의 확인창.
defineEmits<{ (e: 'confirm'): void }>()
const open = defineModel<boolean>({ required: true })
</script>

<template>
  <BaseConfirm
    v-model="open"
    title="작성 중인 내용이 사라져요"
    message="나가면 지금까지 쓴 내용이 저장되지 않아요."
    confirm-label="나가기"
    cancel-label="계속 쓰기"
    danger
    @confirm="$emit('confirm')"
  />
</template>
