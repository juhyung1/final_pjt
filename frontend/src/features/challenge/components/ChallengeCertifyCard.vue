<script setup lang="ts">
import { ACTIVITY_TYPES, activityTypeLabel } from '@/api/challengeView'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import type { ActivityCandidate, ActivityType, ChallengeAction } from '@/types/challenge'
import { cn } from '@/utils/cn'

// S-27 "활동 인증" 카드: 활동 종류(체크인·실험)와 후보를 골라 인증한다. 잠긴 이유는 lockedReason 으로 알려 준다.
interface Props {
  lockedReason: string
  canCertify: boolean
  isBusy: boolean
  busyKey: ChallengeAction | ''
  options: ActivityCandidate[]
  isLoading: boolean
  loadError: string
}

defineProps<Props>()
const activityType = defineModel<ActivityType>('activityType', { required: true })
const selected = defineModel<string>('selected', { required: true })
defineEmits<{ (e: 'submit'): void; (e: 'retry'): void }>()
</script>

<template>
  <BaseCard title="활동 인증">
    <p v-if="lockedReason" class="text-sm text-ink-muted">{{ lockedReason }}</p>
    <form class="mt-3 flex flex-col items-start gap-3" @submit.prevent="$emit('submit')">
      <fieldset
        :class="
          cn(
            'm-0 flex min-w-0 flex-wrap gap-4 border-0 p-0',
            (!canCertify || isBusy) && 'text-ink-muted',
          )
        "
        :disabled="!canCertify || isBusy"
      >
        <legend class="mb-1 p-0 text-sm font-medium">활동 종류</legend>
        <label
          v-for="type in ACTIVITY_TYPES"
          :key="type.value"
          class="inline-flex min-h-8 items-center gap-2"
        >
          <input v-model="activityType" type="radio" name="activityType" :value="type.value" />
          {{ type.label }}
        </label>
      </fieldset>

      <div class="self-stretch">
        <BaseSelect
          v-model="selected"
          label="인증할 활동"
          :disabled="!canCertify || isBusy || isLoading || options.length === 0"
          :hint="
            canCertify && !isLoading && !loadError && options.length === 0
              ? `기간 안에 인증할 수 있는 ${activityTypeLabel(activityType)}이 없어요.`
              : activityType === 'EXPERIMENT'
                ? '회고까지 마쳐서 완료된 실험만 인증할 수 있어요.'
                : ''
          "
        >
          <option value="">{{ isLoading ? '불러오는 중...' : '활동을 골라 주세요' }}</option>
          <option v-for="item in options" :key="item.id" :value="String(item.id)">
            {{ item.date }} · {{ item.label }}
          </option>
        </BaseSelect>
      </div>

      <div
        v-if="loadError"
        class="flex flex-wrap items-center gap-2 text-sm text-danger-ink"
        role="alert"
      >
        <p>{{ loadError }}</p>
        <BaseButton variant="secondary" size="sm" @click="$emit('retry')">다시 시도</BaseButton>
      </div>

      <BaseButton
        type="submit"
        :loading="busyKey === 'certify'"
        :disabled="isBusy || !canCertify || !selected"
      >
        인증하기
      </BaseButton>
    </form>
  </BaseCard>
</template>
