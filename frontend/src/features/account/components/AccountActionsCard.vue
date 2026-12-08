<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'

// 마이페이지 "계정"(Figma S-03): 이 기기에서 로그아웃(파랑 글자 버튼), 탈퇴(coral 글자 + 연한 coral 테두리 버튼).
interface Props {
  loggingOut?: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'logout'): void; (e: 'withdraw'): void }>()
</script>

<template>
  <BaseCard radius="lg" gap="md" title="계정">
    <div class="flex items-center justify-between gap-3">
      <p class="text-label text-ink-soft">이 기기에서 로그아웃해요</p>
      <BaseButton
        variant="secondary"
        class="text-primary-600"
        :loading="loggingOut"
        loading-text="로그아웃 중…"
        @click="$emit('logout')"
      >
        로그아웃
      </BaseButton>
    </div>
    <div class="flex items-center justify-between gap-3">
      <p class="text-label text-ink-soft">
        개인 기록은 삭제되고 글·댓글은 "탈퇴한 사용자"로 남아요
      </p>
      <BaseButton
        variant="secondary"
        class="shrink-0 border-danger-line text-danger-ink"
        @click="$emit('withdraw')"
      >
        탈퇴
      </BaseButton>
    </div>
  </BaseCard>
</template>
