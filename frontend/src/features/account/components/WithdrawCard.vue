<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'

// 회원 탈퇴 확인(Figma S-03 "정말 탈퇴할까요?"): 계정 카드 아래에 펼쳐지는 카드. 비밀번호를 한 번 더 받는다.
// Figma 는 "탈퇴하기"도 파랑 버튼이다. 처리 중에는 닫을 수 없다.
interface Props {
  withdrawing: boolean
  error: string
}

defineProps<Props>()
const password = defineModel<string>('password', { required: true })
defineEmits<{ (e: 'confirm'): void; (e: 'cancel'): void }>()
</script>

<template>
  <BaseCard radius="lg" gap="md" as="form" class="shadow-dialog" @submit.prevent="$emit('confirm')">
    <h2 class="font-heading text-title-card text-ink">정말 탈퇴할까요?</h2>
    <p class="text-label text-ink-soft">
      개인 기록은 삭제되고 글·댓글은 "탈퇴한 회원"으로 남아요. 되돌릴 수 없어요.
    </p>
    <p class="text-label text-ink-soft">
      작성한 글·댓글은 남아요. 남기고 싶지 않다면 탈퇴 전에 먼저 지워 주세요.
    </p>
    <BasePasswordInput
      v-model="password"
      label="비밀번호 확인"
      autocomplete="current-password"
      enterkeyhint="done"
      placeholder="비밀번호"
      required
      :error="error"
    />
    <div class="flex justify-end gap-2">
      <BaseButton
        variant="secondary"
        class="text-primary-600"
        :disabled="withdrawing"
        @click="$emit('cancel')"
      >
        취소
      </BaseButton>
      <BaseButton type="submit" :loading="withdrawing" loading-text="탈퇴 중…">탈퇴하기</BaseButton>
    </div>
  </BaseCard>
</template>
