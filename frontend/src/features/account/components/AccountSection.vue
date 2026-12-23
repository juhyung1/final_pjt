<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { focusFirstField } from '@/utils/focusFirstField'
import type { AccountForm } from '@/types/user'
import { accountLabel } from '@/utils/accountLabel'
import SettingRow from './SettingRow.vue'

// 설정 "개인정보": 이메일(예전 회원은 아이디, 고칠 수 없음)과 닉네임. 닉네임은 "변경"을 누르면 입력칸이 펼쳐진다.
// 바뀐 것이 없으면 저장할 수 없다. 저장되면 접히고, 취소하면 저장된 닉네임으로 되돌린다.
interface Props {
  loaded: boolean
  email: string
  /** 마지막으로 불러오거나 저장한 닉네임 */
  savedNickname: string
  /** 마지막으로 불러오거나 저장한 값과 다른가. 다를 때만 저장할 수 있다 */
  dirty: boolean
  saving: boolean
  /** 닉네임 칸 아래 오류(다른 회원이 쓰는 닉네임, 409 NICKNAME_DUPLICATE) */
  nicknameError?: string
}

const { savedNickname, saving, dirty, nicknameError = '' } = defineProps<Props>()
const account = defineModel<AccountForm>({ required: true })
defineEmits<{ (e: 'save'): void }>()

const isOpen = ref(false)
const form = useTemplateRef<HTMLFormElement>('form')
watch(isOpen, () => focusFirstField(form.value), { flush: 'post' })
watch(
  () => saving,
  (now, before) => {
    if (before && !now && !dirty) isOpen.value = false
  },
)
function cancel() {
  account.value.nickname = savedNickname
  isOpen.value = false
}
</script>

<template>
  <BaseCard radius="lg" title="개인정보">
    <div class="flex flex-col divide-y divide-line-soft">
      <SettingRow
        :label="email ? '이메일' : '아이디'"
        :value="email || accountLabel(account.loginId)"
      />
      <SettingRow
        v-model:open="isOpen"
        label="닉네임"
        :value="savedNickname"
        is-editable
        :disabled="!loaded"
      >
        <form ref="form" class="flex max-w-120 flex-col gap-3" @submit.prevent="$emit('save')">
          <BaseInput
            v-model="account.nickname"
            label="새 닉네임"
            autocomplete="nickname"
            enterkeyhint="done"
            required
            maxlength="50"
            :error="nicknameError"
          />
          <div class="flex gap-2">
            <BaseButton
              type="submit"
              size="sm"
              :disabled="!dirty"
              :loading="saving"
              loading-text="저장 중…"
              >저장</BaseButton
            >
            <BaseButton variant="secondary" size="sm" :disabled="saving" @click="cancel"
              >취소</BaseButton
            >
          </div>
        </form>
      </SettingRow>
    </div>
  </BaseCard>
</template>
