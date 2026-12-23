<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadError from '@/components/record/LoadError.vue'
import AdminCallsChart from '@/features/admin/components/AdminCallsChart.vue'
import AdminTodoCard from '@/features/admin/components/AdminTodoCard.vue'
import { useAdminDashboard } from '@/features/admin/composables/useAdminDashboard'
import { dashboardStats, formatCount, formatLatency } from '@/features/admin/adminDashboardText'

// 운영자 대시보드(읽기 전용): 큰 숫자 4개, 최근 7일 AI 호출 수, 처리할 일.
const { data, loading, loadError, load } = useAdminDashboard()

const stats = computed(() => (data.value ? dashboardStats(data.value) : []))
const noCalls = computed(() => !data.value?.dailyCalls.some((d) => d.calls > 0))
</script>

<template>
  <section class="flex flex-col gap-5">
    <BasePageHeader title="대시보드" />

    <BaseSkeletonArea v-if="loading" class="flex flex-col gap-5">
      <div class="flex flex-col gap-2">
        <BaseSkeleton shape="block" size-class="h-58 lg:h-33" />
        <BaseSkeleton size-class="h-4.75 w-48" />
      </div>
      <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <BaseSkeleton shape="block" size-class="h-84" />
        <BaseSkeleton shape="block" size-class="h-73" />
      </div>
    </BaseSkeletonArea>
    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>
    <BaseEmpty v-else-if="!data" message="보여 줄 데이터가 없어요." />
    <template v-else>
      <div class="flex flex-col gap-2">
        <!-- 칸 사이 선은 바탕색이 틈(gap-px)으로 비쳐 보이는 것이다: 2칸·4칸 어느 배치에서도 선이 맞는다 -->
        <dl
          class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line-card bg-line-soft lg:grid-cols-4"
        >
          <div v-for="stat in stats" :key="stat.label" class="flex flex-col gap-1 bg-surface p-5">
            <dt class="text-label text-ink-soft">{{ stat.label }}</dt>
            <dd class="font-component text-display font-bold text-ink tabular-nums">
              {{ stat.value }}
            </dd>
            <dd class="text-xs text-ink-muted">{{ stat.note }}</dd>
          </div>
        </dl>
        <p class="text-xs text-ink-muted">기준일 {{ data.date }} (서울 시간)</p>
      </div>

      <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <BaseCard title="최근 7일 AI 호출 수">
          <BaseEmpty v-if="noCalls" message="최근 7일 동안 AI 호출 기록이 없어요." />
          <AdminCallsChart v-else :days="data.dailyCalls" />
          <p class="text-xs text-ink-muted">
            오늘 토큰 {{ formatCount(data.aiToday.totalTokens) }} · 평균 응답
            {{ formatLatency(data.aiToday.avgLatencyMs) }}
          </p>
        </BaseCard>
        <AdminTodoCard :todo="data.todo" />
      </div>
    </template>
  </section>
</template>
