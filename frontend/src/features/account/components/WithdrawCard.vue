<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'
import type { GoogleNotice } from '../googleAuthRules'
import { cn } from '@/utils/cn'

// 회원 탈퇴 확인(Figma S-03 "정말 탈퇴할까요?"): 설정의 "회원 탈퇴" 항목. 비밀번호를 한 번 더 받는다.
// 구글 가입 회원(loginType GOOGLE, 12/21)은 비밀번호 대신 "구글로 다시 확인"을 거쳐야 탈퇴하기가 켜진다(5분 안, 한 번).
// 되돌릴 수 없어 "탈퇴하기"는 빨강 버튼이다(12/22). 처리 중에는 닫을 수 없다.
interface Props {
  withdrawing: boolean
  error: string
  loginType?: 'PASSWORD' | 'GOOGLE'
  isReauthed?: boolean
  notice?: GoogleNotice | null
}

const { loginType = 'PASSWORD', isReauthed = false, notice = null } = defineProps<Props>()
const password = defineModel<string>('password', { required: true })
defineEmits<{ (e: 'confirm'): void; (e: 'cancel'): void; (e: 'reauth'): void }>()
</script>

<template>
  <BaseCard radius="lg" gap="md" title="회원 탈퇴" as="form" @submit.prevent="$emit('confirm')">
    <p class="text-body-md font-semibold text-ink">정말 탈퇴할까요?</p>
    <p class="text-label text-ink-soft">
      개인 기록은 삭제되고 글·댓글은 "탈퇴한 회원"으로 남아요. 되돌릴 수 없어요.
    </p>
    <p class="text-label text-ink-soft">
      작성한 글·댓글은 남아요. 남기고 싶지 않다면 탈퇴 전에 먼저 지워 주세요.
    </p>
    <p
      v-if="notice"
      :class="cn('text-label', notice.tone === 'error' ? 'text-danger-600' : 'text-ink-soft')"
      :role="notice.tone === 'error' ? 'alert' : 'status'"
    >
      {{ notice.message }}
    </p>
    <div v-if="loginType === 'GOOGLE'" class="flex flex-col gap-2">
      <p class="text-label text-ink-soft">
        구글로 가입한 계정이라 구글 계정으로 한 번 더 확인해요.
      </p>
      <p v-if="error" class="text-label text-danger-600" role="alert">{{ error }}</p>
      <BaseButton v-if="!isReauthed" variant="secondary" @click="$emit('reauth')">
        구글로 다시 확인
      </BaseButton>
    </div>
    <BasePasswordInput
      v-else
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
      <BaseButton
        type="submit"
        variant="danger"
        :loading="withdrawing"
        loading-text="탈퇴 중…"
        :disabled="loginType === 'GOOGLE' && !isReauthed"
      >
        탈퇴하기
      </BaseButton>
    </div>
  </BaseCard>
</template>
