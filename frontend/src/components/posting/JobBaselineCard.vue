<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { baselineTypeLabel } from '@/api/jobRoles'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { ApiError } from '@/types/api'
import type { Baseline } from '@/types/jobRole'

// S-18 "내 기록과 비교": 직무 기준선 항목마다 내 기록이 있는지 보여 준다. 회원 전용이라 비회원에게는 로그인 안내만 둔다.
interface Props {
  isLoggedIn: boolean
  loginTo: RouteLocationRaw
  baseline: Baseline | null
  loading: boolean
  error: ApiError | null
}

const { baseline } = defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()

const recordedCount = computed(() => baseline?.items.filter((i) => i.hasRecord).length ?? 0)
</script>

<template>
  <BaseCard title="내 기록과 비교">
    <template v-if="!isLoggedIn">
      <p class="text-ink">로그인하면 이 직무의 기준선과 내 경험 기록을 견줘 볼 수 있어요.</p>
      <p><RouterLink class="text-primary" :to="loginTo">로그인하기</RouterLink></p>
    </template>

    <div v-else-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="$emit('retry')">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="baseline">
      <p class="text-body-sm text-ink-muted">
        {{ baselineTypeLabel(baseline.baselineType) }}
        <template v-if="baseline.source"> · 출처 {{ baseline.source }}</template>
        <template v-if="baseline.baseDate"> · 기준일 {{ baseline.baseDate }}</template>
      </p>
      <template v-if="baseline.items.length">
        <p class="font-semibold text-ink" aria-live="polite">
          <!-- 0개를 "기록 없음"처럼 보이게 하지 않는다. 항목의 "미확인"과 같은 뜻으로 맞춘다. -->
          <template v-if="recordedCount > 0">
            {{ baseline.items.length }}개 중 {{ recordedCount }}개에 내 기록이 있어요.
          </template>
          <template v-else>
            {{ baseline.items.length }}개 모두 아직 기록에서 확인하지 못했어요.
          </template>
        </p>
        <ul class="flex flex-col gap-2">
          <li
            v-for="item in baseline.items"
            :key="item.id"
            class="flex flex-wrap items-center justify-between gap-2 rounded-row border border-line px-3 py-2"
          >
            <span class="min-w-0 break-words text-ink">{{ item.name }}</span>
            <BaseChip :tone="item.hasRecord ? 'success' : 'neutral'">
              {{ item.hasRecord ? '내 기록 있음' : '미확인' }}
            </BaseChip>
          </li>
        </ul>
      </template>
      <p v-else class="text-ink-muted">이 직무의 기준선 항목이 아직 없어요.</p>
      <p class="text-body-sm text-ink-muted">
        '미확인'은 기록이 없다는 뜻이 아니라, 아직 기록에서 확인하지 못했다는 뜻이에요.
      </p>
    </template>
  </BaseCard>
</template>
