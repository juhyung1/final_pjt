<script setup lang="ts">
import { computed } from 'vue'
import { ACTIVITY_TYPES, activityTypeLabel } from '@/api/challengeView'
import { formatMonthDay } from '@/utils/formatDate'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseRadio from '@/components/common/BaseRadio.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import type { ActivityCandidate, ActivityType, ChallengeAction } from '@/types/challenge'

// S-27 "인증하기" 카드: 활동 종류(체크아웃·실험 토글)를 고르면 후보가 라디오 줄로 나오고, 하나 골라 인증한다.
// 잠긴 이유는 lockedReason 으로 알려 준다.
interface Props {
  lockedReason: string
  canCertify: boolean
  startDate?: string // 챌린지 기간(체크아웃이 없을 때 안내에 쓴다)
  endDate?: string
  isBusy: boolean
  busyKey: ChallengeAction | ''
  options: ActivityCandidate[]
  isLoading: boolean
  loadError: string
}

const { canCertify, isBusy, options, isLoading, loadError, startDate, endDate } =
  defineProps<Props>()
const activityType = defineModel<ActivityType>('activityType', { required: true })
const selected = defineModel<string>('selected', { required: true })
defineEmits<{ (e: 'submit'): void; (e: 'retry'): void }>()

const typeOptions = computed(() =>
  ACTIVITY_TYPES.map((t) => ({ ...t, disabled: !canCertify || isBusy })),
)
const isEmpty = computed(() => canCertify && !isLoading && !loadError && options.length === 0)
// 체크아웃은 남긴 날(작성일)이 챌린지 기간 안이어야 후보에 나온다. 기간 전에 남긴 체크아웃은 안 나오므로 그 이유를 같이 알린다.
const emptyText = computed(() => {
  if (activityType.value === 'CHECKIN' && startDate && endDate) {
    return `챌린지 기간(${formatMonthDay(startDate)}~${formatMonthDay(endDate)}) 안에 남긴 체크아웃만 인증할 수 있어요.`
  }
  return `기간 안에 인증할 수 있는 ${activityTypeLabel(activityType.value)}이 없어요.`
})
</script>

<template>
  <BaseCard title="인증하기" gap="md">
    <p v-if="lockedReason" class="text-sm text-text-muted">{{ lockedReason }}</p>
    <!-- 참여하기 전·시작 전·끝난 뒤에는 토글과 후보 대신 안내만 보인다(눌러도 되지 않는 칸을 비활성으로 늘어놓지 않는다) -->
    <form v-if="canCertify" class="flex flex-col gap-3" @submit.prevent="$emit('submit')">
      <BaseToggleGroup v-model="activityType" :options="typeOptions" label="활동 종류" />

      <BaseSkeletonList v-if="isLoading" :count="2" item-class="h-11.5" gap-class="gap-2.5" />
      <fieldset
        v-else-if="options.length"
        class="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0"
        :disabled="!canCertify || isBusy"
      >
        <legend class="sr-only">인증할 활동</legend>
        <BaseRadio
          v-for="item in options"
          :key="item.id"
          v-model="selected"
          name="certifyCandidate"
          :value="String(item.id)"
          class="w-full rounded-md border border-border px-3.5 py-3 has-checked:border-primary-600 has-checked:bg-primary-50"
        >
          <span class="text-label">
            <span class="mr-2 font-bold text-primary-700">{{ formatMonthDay(item.date) }}</span>
            <span class="wrap-anywhere text-ink">{{ item.label }}</span>
          </span>
        </BaseRadio>
      </fieldset>
      <p v-else-if="isEmpty" class="text-sm text-text-muted">{{ emptyText }}</p>
      <p v-if="activityType === 'EXPERIMENT'" class="text-xs text-text-muted">
        회고까지 마쳐서 완료된 실험만 인증할 수 있어요.
      </p>

      <div
        v-if="loadError"
        class="flex flex-wrap items-center gap-2 text-sm text-danger-ink"
        role="alert"
      >
        <p>{{ loadError }}</p>
        <BaseButton variant="secondary" size="sm" @click="$emit('retry')">다시 시도</BaseButton>
      </div>

      <div class="flex justify-end">
        <BaseButton
          type="submit"
          :loading="busyKey === 'certify'"
          loading-text="인증 중…"
          :disabled="isBusy || !canCertify || !selected"
        >
          인증하기
        </BaseButton>
      </div>
    </form>
  </BaseCard>
</template>
