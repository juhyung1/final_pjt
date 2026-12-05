<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import type { AccountForm } from '@/types/user'

// 마이페이지 "내 정보": 아이디(고칠 수 없음)·닉네임·학습 단계. 불러오기 전에는 저장할 수 없다.
interface Props {
  loaded: boolean
}

const { loaded } = defineProps<Props>()
const account = defineModel<AccountForm>({ required: true })
defineEmits<{ (e: 'save'): void }>()

// 학습 단계가 서버에서 null 이면 고치기 전까지 null 로 두어 그대로 보낸다(서버는 null 을 바꾸지 않는다).
const learningStage = computed({
  get: () => account.value.learningStage ?? '',
  set: (value: string) => {
    account.value.learningStage = value
  },
})
</script>

<template>
  <BaseCard title="내 정보" as="form" @submit.prevent="$emit('save')">
    <p class="text-body-sm text-ink-soft">아이디: {{ account.loginId }}</p>
    <BaseInput v-model="account.nickname" label="닉네임" required maxlength="50" />
    <BaseInput v-model="learningStage" label="학습 단계" maxlength="50" />
    <div><BaseButton type="submit" :disabled="!loaded">저장</BaseButton></div>
  </BaseCard>
</template>
