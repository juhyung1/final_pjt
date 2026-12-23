<script setup lang="ts">
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import { DRAFT_LEAVE_MESSAGE, DRAFT_LEAVE_TITLE } from '@/composables/useDraft'

// 작성 중에 나가려 할 때의 확인창. 쓰던 글은 useDraft 가 임시저장하므로 다른 작성 화면과 같은 문구를 쓴다.
defineEmits<{ (e: 'confirm'): void }>()
const open = defineModel<boolean>({ required: true })
</script>

<template>
  <BaseConfirm
    v-model="open"
    :title="DRAFT_LEAVE_TITLE"
    :message="DRAFT_LEAVE_MESSAGE"
    confirm-label="나가기"
    cancel-label="계속 쓰기"
    @confirm="$emit('confirm')"
  />
</template>
