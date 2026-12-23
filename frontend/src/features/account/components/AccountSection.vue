<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import type { AccountForm } from '@/types/user'

// 설정 "개인정보": 아이디(고칠 수 없음)·닉네임. 저장하면 "저장했어요" 알림이 뜬다(Figma S-03).
// 불러오기 전이나 바뀐 것이 없으면 저장할 수 없다.
interface Props {
  loaded: boolean
  /** 마지막으로 불러오거나 저장한 값과 다른가. 다를 때만 저장할 수 있다 */
  dirty: boolean
  saving: boolean
  /** 닉네임 칸 아래 오류(다른 회원이 쓰는 닉네임, 409 NICKNAME_DUPLICATE) */
  nicknameError?: string
}

const { nicknameError = '' } = defineProps<Props>()
const account = defineModel<AccountForm>({ required: true })
defineEmits<{ (e: 'save'): void }>()
</script>

<template>
  <BaseCard radius="lg" gap="md" title="개인정보" as="form" @submit.prevent="$emit('save')">
    <BaseInput :model-value="account.loginId" label="아이디" disabled />
    <BaseInput
      v-model="account.nickname"
      label="닉네임"
      autocomplete="nickname"
      enterkeyhint="done"
      required
      :disabled="!loaded"
      maxlength="50"
      :error="nicknameError"
    />
    <div class="flex justify-end">
      <BaseButton
        class="*:self-end"
        type="submit"
        :disabled="!loaded || !dirty"
        :disabled-reason="loaded && !dirty ? '바뀐 내용이 없어요' : ''"
        :loading="saving"
        loading-text="저장 중…"
      >
        저장
      </BaseButton>
    </div>
  </BaseCard>
</template>
