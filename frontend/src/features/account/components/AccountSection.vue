<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import type { AccountForm } from '@/types/user'

// 마이페이지 "내 정보": 아이디(고칠 수 없음)·닉네임. 저장 결과는 버튼 왼쪽에 "저장했어요"로 보인다(Figma S-03).
// 학습 단계는 위의 "학습 단계" 카드가 맡는다. 불러오기 전에는 저장할 수 없다.
interface Props {
  loaded: boolean
  saved: boolean
  saving: boolean
  /** 닉네임 칸 아래 오류(다른 회원이 쓰는 닉네임, 409 NICKNAME_DUPLICATE) */
  nicknameError?: string
}

const { nicknameError = '' } = defineProps<Props>()
const account = defineModel<AccountForm>({ required: true })
defineEmits<{ (e: 'save'): void }>()
</script>

<template>
  <BaseCard radius="lg" gap="md" title="내 정보" as="form" @submit.prevent="$emit('save')">
    <BaseInput :model-value="account.loginId" label="아이디" disabled />
    <BaseInput
      v-model="account.nickname"
      label="닉네임"
      autocomplete="nickname"
      enterkeyhint="done"
      required
      maxlength="50"
      :error="nicknameError"
    />
    <div class="flex items-center justify-between gap-3">
      <p v-if="saved" class="text-label font-bold text-success-600" role="status">저장했어요</p>
      <span v-else />
      <BaseButton
        type="submit"
        :disabled="!loaded"
        :loading="saving"
        loading-text="저장 중…"
        :success="saved"
        success-text="저장됨"
      >
        저장
      </BaseButton>
    </div>
  </BaseCard>
</template>
