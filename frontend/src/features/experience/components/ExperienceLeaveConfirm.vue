<script setup lang="ts">
import BaseConfirm from '@/components/common/BaseConfirm.vue'

// 작성 중에 나가려 할 때의 확인창. 경험은 이미 저장하고 체크아웃만 남았으면 사라지는 것이 다르다.
interface Props {
  isExperienceSaved: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'confirm'): void }>()
const open = defineModel<boolean>({ required: true })
</script>

<template>
  <BaseConfirm
    v-model="open"
    title="작성 중인 내용이 사라져요"
    :message="
      isExperienceSaved
        ? '처음 저장한 경험 기록만 남아요. 나가면 그 뒤에 고친 내용과 체크아웃은 저장되지 않아요.'
        : '나가면 지금까지 쓴 내용이 저장되지 않아요.'
    "
    confirm-label="나가기"
    cancel-label="계속 쓰기"
    danger
    @confirm="$emit('confirm')"
  />
</template>
