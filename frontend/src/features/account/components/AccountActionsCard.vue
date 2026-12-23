<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { TOUR_REPLAY_ROUTE } from '@/features/tour/tourLogic'

// 설정 "계정 관리": 온보딩 다시 보기(홈으로 가서 안내를 연다), 이 기기에서 로그아웃, 맨 아래 작은 글자 "회원 탈퇴"(누르면 창이 뜬다).
interface Props {
  loggingOut?: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'logout'): void; (e: 'withdraw'): void }>()
</script>

<template>
  <BaseCard radius="lg" gap="md" title="계정 관리">
    <div class="flex items-center justify-between gap-3">
      <p class="text-label text-ink-soft">홈 화면 안내를 처음부터 다시 봐요</p>
      <BaseButton variant="secondary" size="sm" class="shrink-0" :to="TOUR_REPLAY_ROUTE">
        온보딩 다시 보기
      </BaseButton>
    </div>
    <div class="flex items-center justify-between gap-3">
      <p class="text-label text-ink-soft">이 기기에서 로그아웃해요</p>
      <BaseButton
        variant="secondary"
        size="sm"
        class="shrink-0"
        :loading="loggingOut"
        loading-text="로그아웃 중…"
        @click="$emit('logout')"
      >
        로그아웃
      </BaseButton>
    </div>
    <div class="border-t border-line-soft pt-4">
      <BaseTextButton tone="muted" size="sm" @click="$emit('withdraw')">회원 탈퇴</BaseTextButton>
    </div>
  </BaseCard>
</template>
