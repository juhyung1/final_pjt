<script setup lang="ts">
import { aiErrorMessage } from '@/utils/aiErrorMessage'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { AiJobError } from '@/types/ai'

// 접수 단계에서 서버가 거절한 직무 비교(400·404·409). 같은 요청을 다시 보내도 소용없어서 "다시 시도"는 없고,
// 직무를 다시 고르러 가는 길을 준다. 키 재사용(rekey)만 새 요청 키로 다시 보내는 버튼을 둔다.
interface Props {
  error: AiJobError
  /** true 면 새 요청 키로 다시 보내는 버튼을 보인다(IDEMPOTENCY_KEY_REUSED) */
  rekey?: boolean
}

const { rekey = false } = defineProps<Props>()
defineEmits<{ (e: 'rekey'): void }>()
</script>

<template>
  <BaseCard gap="md" role="alert">
    <h2 class="font-heading text-title-md text-ink">이 직무 쌍은 비교하지 못했어요</h2>
    <p class="text-body-md break-words text-ink-soft">
      {{ aiErrorMessage(error.code, 'JOB_COMPARE', error.message) }}
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton v-if="rekey" variant="secondary" @click="$emit('rekey')"
        >새로 요청하기</BaseButton
      >
      <BaseButton :variant="rekey ? 'ghost' : 'primary'" :to="{ name: 'JobList' }">
        직무 다시 고르기
      </BaseButton>
    </div>
  </BaseCard>
</template>
