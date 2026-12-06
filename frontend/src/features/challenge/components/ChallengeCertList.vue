<script setup lang="ts">
import { activityTypeLabel } from '@/api/challengeView'
import { formatMonthDay } from '@/utils/formatDate'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { Certification } from '@/types/challenge'
import { cn } from '@/utils/cn'

// S-27 "인증 내역" 카드(건수 칩). 줄마다 날짜 · 종류 칩 · 활동 이름(실험은 상세로, 체크인은 경험 기록(S-08)으로 잇는다)과
// 진행 중이면 빨간 "취소" 글자 버튼으로 인증을 취소한다.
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

const LABEL = 'min-w-0 flex-1 wrap-anywhere text-label'
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <div class="flex items-center gap-2">
        <h2 class="font-heading text-title-sm text-ink">인증 내역</h2>
        <BaseChip tone="strong" shape="pill">{{ certifications.length }}</BaseChip>
      </div>
    </template>
    <p v-if="certifications.length === 0" class="text-sm text-text-muted">
      아직 인증한 활동이 없어요.
    </p>
    <ul v-else class="flex flex-col">
      <li
        v-for="cert in certifications"
        :key="cert.id"
        class="flex items-center gap-3 border-b border-line-card py-3.5 first:pt-0 last:border-b-0 last:pb-0"
      >
        <time class="flex-none text-label font-bold text-primary-700" :datetime="cert.activityDate">
          {{ formatMonthDay(cert.activityDate) }}
        </time>
        <BaseChip tone="neutral" shape="pill">{{ activityTypeLabel(cert.activityType) }}</BaseChip>
        <RouterLink
          v-if="cert.activityType === 'EXPERIMENT'"
          :class="cn(LABEL, 'text-ink no-underline hover:underline')"
          :to="{ name: 'ExperimentDetail', params: { id: cert.activityId } }"
        >
          {{ cert.label }}
        </RouterLink>
        <button
          v-else
          type="button"
          :class="cn(LABEL, 'cursor-pointer text-left text-ink hover:underline disabled:cursor-not-allowed disabled:opacity-50')"
          :disabled="isBusy"
          @click="$emit('open-checkin', cert)"
        >
          {{ cert.label }}
        </button>
        <BaseTextButton
          tone="danger"
          size="sm"
          class="flex-none disabled:opacity-50"
          :disabled="!canCertify || isBusy"
          :aria-label="`${cert.label} 인증 취소`"
          @click="$emit('uncertify', cert)"
        >
          취소
        </BaseTextButton>
      </li>
    </ul>
  </BaseCard>
</template>
