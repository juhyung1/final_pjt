<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadError from '@/components/record/LoadError.vue'
import AdminTabs from '@/features/admin/components/AdminTabs.vue'
import { useAdminDashboard } from '@/features/admin/composables/useAdminDashboard'
import {
  ACTIVE_USER_NOTE,
  UNCOLLECTED,
  barPercent,
  formatCount,
  formatLatency,
  formatRate,
  shortDate,
} from '@/features/admin/adminDashboardText'

// 운영자 대시보드(읽기 전용): 가입자·오늘 활성 사용자·오늘 AI 사용량·최근 7일 호출 수.
const { data, loading, loadError, load } = useAdminDashboard()

const stats = computed(() => {
  const d = data.value
  if (!d) return []
  return [
    { label: '전체 가입자', value: `${formatCount(d.totalUsers)}명` },
    { label: '오늘 신규 가입', value: `${formatCount(d.newUsersToday)}명` },
    { label: '오늘 활성 사용자', value: `${formatCount(d.activeUsersToday)}명` },
  ]
})

const aiStats = computed(() => {
  const ai = data.value?.aiToday
  if (!ai) return []
  return [
    { label: '호출 수', value: `${formatCount(ai.calls)}회` },
    { label: '토큰 합계', value: `${formatCount(ai.totalTokens)}` },
    { label: '입력·출력 토큰', value: UNCOLLECTED },
    { label: '오류', value: `${formatCount(ai.errors)}건 (${formatRate(ai.errorRate)})` },
    { label: '평균 응답 시간', value: formatLatency(ai.avgLatencyMs) },
  ]
})

const noCalls = computed(() => !data.value?.dailyCalls.some((d) => d.calls > 0))
</script>

<template>
  <section class="flex flex-col gap-6">
    <BasePageHeader title="대시보드" />

    <AdminTabs />

    <BaseSkeletonArea v-if="loading" class="flex flex-col gap-6">
      <BaseSkeleton size-class="h-5.5 w-48" />
      <div class="flex flex-col gap-3">
        <BaseSkeleton size-class="h-6.5 w-16" />
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <BaseSkeleton v-for="n in 3" :key="n" shape="block" size-class="h-23.5" />
        </div>
        <BaseSkeleton size-class="h-9 w-full sm:h-4.5 sm:w-1/2" />
      </div>
      <div class="flex flex-col gap-3">
        <BaseSkeleton size-class="h-6.5 w-32" />
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <BaseSkeleton v-for="n in 5" :key="n" shape="block" size-class="h-22" />
        </div>
      </div>
      <div class="flex flex-col gap-3">
        <BaseSkeleton size-class="h-6.5 w-40" />
        <BaseSkeleton shape="block" size-class="h-45" />
      </div>
    </BaseSkeletonArea>
    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>
    <BaseEmpty v-else-if="!data" message="보여 줄 데이터가 없어요." />
    <template v-else>
      <p class="text-sm text-muted">기준일 {{ data.date }} (서울 시간)</p>

      <div>
        <h2 class="mb-3 text-lg font-bold">회원</h2>
        <dl class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div v-for="s in stats" :key="s.label" class="rounded-lg border bg-surface p-4">
            <dt class="text-sm text-muted">{{ s.label }}</dt>
            <dd class="mt-1 text-2xl font-bold">{{ s.value }}</dd>
          </div>
        </dl>
        <p class="mt-2 text-sm text-muted">{{ ACTIVE_USER_NOTE }}</p>
      </div>

      <div>
        <h2 class="mb-3 text-lg font-bold">오늘 AI 사용량</h2>
        <dl class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div v-for="s in aiStats" :key="s.label" class="rounded-lg border bg-surface p-4">
            <dt class="text-sm text-muted">{{ s.label }}</dt>
            <dd class="mt-1 text-xl font-bold break-words">{{ s.value }}</dd>
          </div>
        </dl>
      </div>

      <div>
        <h2 class="mb-3 text-lg font-bold">최근 7일 AI 호출 수</h2>
        <BaseEmpty v-if="noCalls" message="최근 7일 동안 AI 호출 기록이 없어요." />
        <ul
          v-else
          class="flex items-end gap-2 rounded-lg border bg-surface p-4"
          aria-label="일별 AI 호출 수"
        >
          <li
            v-for="d in data.dailyCalls"
            :key="d.date"
            class="flex min-w-0 flex-1 flex-col items-center gap-1"
          >
            <span class="text-sm font-bold">{{ formatCount(d.calls) }}</span>
            <span class="flex h-24 w-full items-end" aria-hidden="true">
              <span
                class="w-full rounded-t bg-primary-600"
                :style="{
                  height: `${Math.max(barPercent(d, data.dailyCalls), d.calls > 0 ? 4 : 0)}%`,
                }"
              />
            </span>
            <span class="text-xs text-muted">{{ shortDate(d.date) }}</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>
