<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'
import { focusFirstField } from '@/utils/focusFirstField'
import { usePasswordChange } from '../composables/usePasswordChange'
import PasswordRuleList from './PasswordRuleList.vue'
import SettingRow from './SettingRow.vue'

// 설정 "비밀번호". 비밀번호로 로그인하는 회원에게만 보인다(구글 가입 회원은 비밀번호가 없다). "변경"을 누르면 입력칸이 펼쳐진다.
const {
  form,
  submitting,
  isChanged,
  formError,
  fieldErrors,
  onBlur,
  onCurrentBlur,
  submit,
  reset,
} = usePasswordChange()

const isOpen = ref(false)
const formEl = useTemplateRef<HTMLFormElement>('formEl')
watch(
  isOpen,
  (open) => {
    if (open) isChanged.value = false
    focusFirstField(formEl.value)
  },
  { flush: 'post' },
)
watch(isChanged, (changed) => {
  if (changed) isOpen.value = false
})
function cancel() {
  reset()
  isOpen.value = false
}
</script>

<template>
  <BaseCard radius="lg" title="비밀번호">
    <SettingRow v-model:open="isOpen" label="비밀번호" value="••••••••" is-editable>
      <form ref="formEl" class="flex max-w-120 flex-col gap-4" novalidate @submit.prevent="submit">
        <BasePasswordInput
          v-model="form.currentPassword"
          label="현재 비밀번호"
          autocomplete="current-password"
          enterkeyhint="next"
          required
          :error="fieldErrors.currentPassword"
          @blur="onCurrentBlur"
        />
        <BasePasswordInput
          v-model="form.newPassword"
          label="새 비밀번호"
          autocomplete="new-password"
          enterkeyhint="next"
          placeholder="8~20자, 영어·숫자·특수문자 포함"
          required
          :error="fieldErrors.newPassword"
          @blur="onBlur('newPassword')"
        />
        <PasswordRuleList :password="form.newPassword" class="-mt-2" />
        <BasePasswordInput
          v-model="form.passwordConfirm"
          label="새 비밀번호 확인"
          autocomplete="new-password"
          enterkeyhint="done"
          required
          :error="fieldErrors.passwordConfirm"
          @blur="onBlur('passwordConfirm')"
        />
        <p v-if="formError" class="text-label text-danger-600" role="alert">{{ formError }}</p>
        <div class="flex gap-2">
          <BaseButton type="submit" size="sm" :loading="submitting" loading-text="바꾸는 중…">
            비밀번호 바꾸기
          </BaseButton>
          <!-- 입력칸을 벗어나며 뜨는 오류로 버튼이 밀려 눌리지 않는 일을 막으려고 mousedown 에서 초점을 옮기지 않는다 -->
          <BaseButton
            variant="secondary"
            size="sm"
            :disabled="submitting"
            @mousedown.prevent
            @click="cancel"
            >취소</BaseButton
          >
        </div>
      </form>
    </SettingRow>
    <p v-if="isChanged" class="text-label font-bold text-success-600" role="status">
      비밀번호를 바꿨어요. 다른 기기에서는 다시 로그인해야 해요.
    </p>
  </BaseCard>
</template>
