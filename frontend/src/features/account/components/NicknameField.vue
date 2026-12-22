<script setup lang="ts">
import { toApiError } from '@/api/http'
import { checkNickname } from '@/api/users'
import BaseInput from '@/components/common/BaseInput.vue'
import { useNicknameCheck } from '../composables/useNicknameCheck'

// S-02 닉네임 칸(이메일 가입·구글 가입). 칸을 벗어나면 겹치는지 확인해 바로 아래에 알린다. 버튼은 없다.
interface Props {
  /** 가입 버튼이나 서버가 알려 준 닉네임 칸 오류. 있으면 확인 결과보다 먼저 보인다 */
  error?: string
}

const { error = '' } = defineProps<Props>()
const nickname = defineModel<string>({ required: true })
const emit = defineEmits<{ (e: 'blur'): void }>()

const { available, check } = useNicknameCheck(
  () => nickname.value,
  (value) =>
    checkNickname(value).catch((failure) => {
      toApiError(failure) // 읽어 두면 전역 오류 토스트가 뜨지 않는다
      throw failure
    }),
)

function onBlur() {
  emit('blur')
  void check()
}
</script>

<template>
  <div class="flex flex-col gap-1">
    <BaseInput
      v-model="nickname"
      label="닉네임"
      autocomplete="nickname"
      enterkeyhint="done"
      placeholder="다른 사람에게 보이는 이름"
      required
      :error="error || (available === false ? '이미 사용 중이에요' : '')"
      @blur="onBlur"
    />
    <p v-if="!error && available" class="text-xs text-success-600" role="status">
      사용할 수 있어요
    </p>
  </div>
</template>
