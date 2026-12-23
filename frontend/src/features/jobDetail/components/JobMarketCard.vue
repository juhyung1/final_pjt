<script setup lang="ts">
import { computed } from 'vue'
import { ratioText } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseDonut from '@/components/common/BaseDonut.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { ApiError } from '@/types/api'
import type { RequirementStats } from '@/types/posting'
import type { CareerShares } from '../jobFit'

// S-18 "공고에서 본 이 직무"(12/23): 요구 역량 빈도 막대와 열린 공고의 경력 조건 도넛. 외부 통계가 없어 우리 사이트 공고로 센다.
interface Props {
  stats: RequirementStats | null
  careers: CareerShares | null
  openCount: number | null
  loading: boolean
  error: ApiError | null
}

const { stats, careers } = defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()

const MAX_BARS = 6
const bars = computed(() => stats?.items.slice(0, MAX_BARS) ?? [])
const careerRows = computed(() => [
  {
    label: '신입',
    value: careers?.newcomer ?? 0,
    stroke: 'stroke-primary-600',
    dot: 'bg-primary-600',
  },
  { label: '경력', value: careers?.experienced ?? 0, stroke: 'stroke-ink', dot: 'bg-ink' },
  {
    label: '경력 무관',
    value: careers?.any ?? 0,
    stroke: 'stroke-primary-100',
    dot: 'bg-primary-100',
  },
])
</script>

<template>
  <BaseCard title="공고에서 본 이 직무" gap="md">
    <BaseSkeletonList v-if="loading" :count="1" item-class="h-100 lg:h-62" />
    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" size="sm" @click="$emit('retry')">다시 시도</BaseButton>
    </LoadError>
    <div v-else class="grid gap-8 lg:grid-cols-[3fr_2fr]">
      <section class="flex min-w-0 flex-col gap-3" aria-labelledby="job-requirement-title">
        <h3 id="job-requirement-title" class="text-body-md font-semibold text-ink">
          요구 역량 빈도
        </h3>
        <ul v-if="bars.length" class="flex flex-col gap-3">
          <li v-for="bar in bars" :key="bar.competencyId" class="flex items-center gap-3">
            <span class="w-32 shrink-0 text-sm wrap-anywhere text-ink sm:w-44">{{ bar.name }}</span>
            <span class="h-2 min-w-0 flex-1 rounded-full bg-neutral-100" aria-hidden="true">
              <span
                class="block h-full rounded-full bg-primary-600"
                :style="{ width: `${bar.ratio}%` }"
              />
            </span>
            <span class="w-12 shrink-0 text-right text-xs text-ink-soft">{{
              ratioText(bar.ratio)
            }}</span>
          </li>
        </ul>
        <p v-else class="text-sm text-ink-muted">아직 요구 역량을 확인한 공고가 없어요.</p>
        <p v-if="stats && bars.length" class="text-xs text-ink-muted">
          fitroute 등록 공고 {{ stats.postingCount }}건 중 그 역량을 요구한 비율(마감 포함)
        </p>
      </section>
      <section class="flex min-w-0 flex-col gap-3" aria-labelledby="job-career-title">
        <h3 id="job-career-title" class="text-body-md font-semibold text-ink">공고 경력 분포</h3>
        <div v-if="openCount" class="flex items-center gap-6">
          <BaseDonut
            :segments="careerRows.map((row) => ({ value: row.value, color: row.stroke }))"
            :total="openCount"
          />
          <ul class="flex flex-col gap-1.5 text-sm text-ink">
            <li v-for="row in careerRows" :key="row.label" class="flex items-center gap-2">
              <span :class="['size-2.5 rounded-full', row.dot]" aria-hidden="true" />
              {{ row.label }} {{ row.value }}건
            </li>
          </ul>
        </div>
        <p v-else class="text-sm text-ink-muted">지금 열린 공고가 없어요.</p>
        <p v-if="openCount" class="text-xs text-ink-muted">
          fitroute 등록 공고 중 마감 전 {{ openCount }}건 기준
        </p>
      </section>
    </div>
  </BaseCard>
</template>
