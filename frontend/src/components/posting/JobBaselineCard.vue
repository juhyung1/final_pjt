<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { baselineTypeLabel } from '@/api/jobRoles'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { ApiError } from '@/types/api'
import type { Baseline } from '@/types/jobRole'

// S-18 오른쪽 "기준선 대비 내 기록"(회원 칩): 직무 기준선 항목마다 내 기록이 있는지 한 줄씩(이름 · 상태 칩) 보여 준다.
// 회원 전용이라 비회원에게는 연한 안내 상자에 로그인 안내만 둔다.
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
  <section class="flex flex-col gap-3 rounded-lg border border-line-card bg-surface p-6">
    <header class="flex items-center gap-2">
      <h2 class="font-heading text-title-lg text-ink">기준선 대비 내 기록</h2>
      <BaseChip tone="strong">회원</BaseChip>
    </header>

    <div v-if="!isLoggedIn" class="rounded-row bg-surface-soft p-3 text-xs text-ink-soft">
      로그인하면 이 영역에서 내 기록과 견줘 볼 수 있어요.
      <RouterLink class="font-semibold text-primary-600" :to="loginTo">로그인하기</RouterLink>
    </div>

    <div v-else-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="$emit('retry')">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="baseline">
      <p class="text-xs text-text-muted">
        {{ baselineTypeLabel(baseline.baselineType) }}
        <template v-if="baseline.source"> · 출처 {{ baseline.source }}</template>
        <template v-if="baseline.baseDate"> · 기준일 {{ baseline.baseDate }}</template>
      </p>
      <template v-if="baseline.items.length">
        <p class="text-sm font-semibold text-ink" aria-live="polite">
          <!-- 0개를 "기록 없음"처럼 보이게 하지 않는다. 항목의 "미확인"과 같은 뜻으로 맞춘다. -->
          <template v-if="recordedCount > 0">
            {{ baseline.items.length }}개 중 {{ recordedCount }}개에 내 기록이 있어요.
          </template>
          <template v-else>
            {{ baseline.items.length }}개 모두 아직 기록에서 확인하지 못했어요.
          </template>
        </p>
        <ul class="flex flex-col">
          <li
            v-for="item in baseline.items"
            :key="item.id"
            class="flex items-center justify-between gap-2 border-t border-line-soft py-3 first:border-t-0"
          >
            <span class="min-w-0 text-sm font-semibold break-words text-ink">{{ item.name }}</span>
            <BaseChip :tone="item.hasRecord ? 'success' : 'neutral'" shape="pill">
              {{ item.hasRecord ? '내 기록 있음' : '미확인' }}
            </BaseChip>
          </li>
        </ul>
      </template>
      <p v-else class="text-sm text-text-muted">이 직무의 기준선 항목이 아직 없어요.</p>
      <p class="rounded-row bg-surface-soft p-3 text-xs text-text-muted">
        '미확인'은 기록이 없다는 뜻이 아니라, 아직 기록에서 확인하지 못했다는 뜻이에요.
      </p>
    </template>
  </section>
</template>
