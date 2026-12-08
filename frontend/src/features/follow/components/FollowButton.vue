<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'

// 팔로우 버튼(Figma S-04): 팔로우 전은 파랑 "팔로우", 팔로우 중은 흰 바탕 "팔로우 중"(누르면 확인 없이 취소). 처리 중에는 눌러도 반응하지 않는다.
interface Props {
  following: boolean
  pending: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'toggle'): void }>()
</script>

<template>
  <BaseButton
    :variant="following ? 'secondary' : 'primary'"
    :loading="pending"
    loading-text="처리 중…"
    :aria-pressed="following"
    @click="$emit('toggle')"
  >
    {{ following ? '팔로우 중' : '팔로우' }}
  </BaseButton>
</template>
