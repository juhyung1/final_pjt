<script setup lang="ts">
import { ref } from 'vue'
import { activityTypeLabel } from '@/api/challengeView'
import { formatMonthDay } from '@/utils/formatDate'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { Certification } from '@/types/challenge'
import { cn } from '@/utils/cn'

// S-27 "인증 내역" 카드. 한 줄에 날짜 · 종류 · 활동 이름(길면 …, 실험은 상세로, 체크아웃은 경험 기록(S-08)으로 잇는다)과
// 진행 중이면 회색 "취소" 글자 버튼으로 인증을 취소한다.
interface Props {
  certifications: Certification[]
  canCertify: boolean
  isBusy: boolean
}

defineProps<Props>()
const emit = defineEmits<{
  (e: 'open-checkin', cert: Certification): void
  (e: 'uncertify', cert: Certification): void
}>()

// 취소는 바로 하지 않고 한 번 묻는다(다른 삭제와 같은 확인창). 확인하면 uncertify 를 내보내고 창을 닫는다.
const pending = ref<Certification | null>(null)
const confirmOpen = ref(false)
function askUncertify(cert: Certification) {
  pending.value = cert
  confirmOpen.value = true
}
function confirmUncertify() {
  const cert = pending.value
  confirmOpen.value = false
  if (cert) emit('uncertify', cert)
}

const LABEL = 'min-w-0 flex-1 truncate text-sm'
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <div class="border-b border-line pb-3">
        <h2 class="font-heading text-title-sm text-ink">
          인증 내역 <span class="text-sm text-ink-soft">{{ certifications.length }}건</span>
        </h2>
      </div>
    </template>
    <p v-if="certifications.length === 0" class="text-sm text-text-muted">
      아직 인증한 활동이 없어요.
    </p>
    <ul v-else class="flex flex-col">
      <li
        v-for="cert in certifications"
        :key="cert.id"
        class="flex items-center gap-3 border-b border-line-card py-2.5 first:pt-0 last:border-b-0 last:pb-0"
      >
        <time class="flex-none text-label font-bold text-primary-700" :datetime="cert.activityDate">
          {{ formatMonthDay(cert.activityDate) }}
        </time>
        <span class="flex-none text-xs text-ink-muted">{{
          activityTypeLabel(cert.activityType)
        }}</span>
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
          :class="
            cn(
              LABEL,
              'cursor-pointer text-left text-ink hover:underline disabled:cursor-not-allowed disabled:opacity-50',
            )
          "
          :disabled="isBusy"
          @click="$emit('open-checkin', cert)"
        >
          {{ cert.label }}
        </button>
        <BaseTextButton
          tone="muted"
          size="sm"
          class="flex-none disabled:opacity-50"
          :disabled="!canCertify || isBusy"
          :aria-label="`${cert.label} 인증 취소`"
          @click="askUncertify(cert)"
        >
          취소
        </BaseTextButton>
      </li>
    </ul>
    <BaseConfirm
      v-model="confirmOpen"
      title="이 인증을 취소할까요?"
      :message="`${pending?.label ?? ''}\n인증을 취소하면 달성도가 줄어요. 기간 안에는 다시 인증할 수 있어요.`"
      confirm-label="인증 취소"
      cancel-label="그대로 두기"
      danger
      @confirm="confirmUncertify"
    />
  </BaseCard>
</template>
