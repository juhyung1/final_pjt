<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { ChallengeAction } from '@/types/challenge'

// S-27 "참여" 카드: 참여하기 / 참여 취소. 변경 요청이 진행 중이면(busy) 버튼을 잠근다.
interface Props {
  isJoined: boolean
  period: string
  busyKey: ChallengeAction | ''
  isBusy: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'join'): void; (e: 'leave'): void }>()
</script>

<template>
  <BaseCard title="참여">
    <div class="flex flex-wrap items-center gap-3">
      <template v-if="!isJoined">
        <BaseButton
          :loading="busyKey === 'join'"
          :disabled="isBusy || period === 'ENDED'"
          @click="$emit('join')"
        >
          참여하기
        </BaseButton>
        <p class="text-body-sm text-ink-muted">
          {{
            period === 'ENDED'
              ? '끝난 챌린지에는 참여할 수 없어요.'
              : period === 'UPCOMING'
                ? '시작 전에도 미리 참여할 수 있어요.'
                : '참여한 뒤에 체크인·실험을 인증할 수 있어요.'
          }}
        </p>
      </template>
      <template v-else>
        <BaseButton
          variant="secondary"
          :loading="busyKey === 'leave'"
          :disabled="isBusy"
          @click="$emit('leave')"
        >
          참여 취소
        </BaseButton>
        <p class="text-body-sm text-ink-muted">
          취소해도 인증 기록은 남아 있다가 다시 참여하면 되살아나요.
        </p>
      </template>
    </div>
  </BaseCard>
</template>
