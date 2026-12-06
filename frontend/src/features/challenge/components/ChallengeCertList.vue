<script setup lang="ts">
import { activityTypeLabel } from '@/api/challengeView'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { Certification } from '@/types/challenge'
import { cn } from '@/utils/cn'

// S-27 "인증 내역" 카드. 실험은 상세로, 체크인은 경험 기록(S-08)으로 잇고, 진행 중이면 인증을 취소할 수 있다.
interface Props {
  certifications: Certification[]
  canCertify: boolean
  isBusy: boolean
}

defineProps<Props>()
defineEmits<{
  (e: 'open-checkin', cert: Certification): void
  (e: 'uncertify', cert: Certification): void
}>()

const LABEL = 'min-w-0 wrap-anywhere'
</script>

<template>
  <BaseCard title="인증 내역">
    <p v-if="certifications.length === 0" class="text-sm text-ink-muted">
      아직 인증한 활동이 없어요.
    </p>
    <ul v-else class="flex flex-col gap-3">
      <li
        v-for="cert in certifications"
        :key="cert.id"
        class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line pb-3 last:border-b-0 last:pb-0"
      >
        <div class="flex min-w-0 grow shrink basis-48 flex-col gap-0.5">
          <span class="text-xs text-ink-muted">{{ activityTypeLabel(cert.activityType) }}</span>
          <RouterLink
            v-if="cert.activityType === 'EXPERIMENT'"
            :class="cn(LABEL, 'text-primary-600')"
            :to="{ name: 'ExperimentDetail', params: { id: cert.activityId } }"
          >
            {{ cert.label }}
          </RouterLink>
          <button
            v-else
            type="button"
            :class="
              cn(
                LABEL,
                'cursor-pointer border-0 bg-transparent p-0 text-left text-primary-600 underline disabled:cursor-not-allowed disabled:opacity-50',
              )
            "
            :disabled="isBusy"
            @click="$emit('open-checkin', cert)"
          >
            {{ cert.label }}
          </button>
          <time class="text-xs text-ink-muted" :datetime="cert.activityDate">{{
            cert.activityDate
          }}</time>
        </div>
        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="!canCertify || isBusy"
          :aria-label="`${cert.label} 인증 취소`"
          @click="$emit('uncertify', cert)"
        >
          인증 취소
        </BaseButton>
      </li>
    </ul>
  </BaseCard>
</template>
