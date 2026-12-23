<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseDonut from '@/components/common/BaseDonut.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { ApiError } from '@/types/api'
import type { RoleScore } from '../jobFit'

// S-18 오른쪽 "나와 맞는 정도"(12/23): 핵심 역량 중 내 기록에 있는 수(도넛), 내 적합도, 열린 공고 수, 이 직무로 한 실험 수.
// 비회원이면 내 기록 부분만 로그인 안내로 바뀌고 열린 공고 수는 그대로 보인다.
interface Props {
  isLoggedIn: boolean
  loginTo: RouteLocationRaw
  loading: boolean
  error: ApiError | null
  total: number
  matched: number
  score: RoleScore
  experimentCount: number
  /** 마감 전 공고 수. 아직 모르면 null */
  openCount: number | null
}

defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()

const ROW = 'flex items-start justify-between gap-3 py-2.5'
</script>

<template>
  <BaseCard title="나와 맞는 정도" gap="md">
    <p v-if="!isLoggedIn" class="text-sm text-ink-muted">
      로그인하면 핵심 역량이 내 기록에 있는지, 내 적합도가 몇 점인지 보여요.
      <RouterLink class="font-semibold text-primary-600" :to="loginTo">로그인하기</RouterLink>
    </p>
    <BaseSkeletonList v-else-if="loading" :count="1" item-class="h-41" />
    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" size="sm" @click="$emit('retry')">다시 시도</BaseButton>
    </LoadError>
    <div v-else-if="total" class="flex items-center gap-4">
      <BaseDonut :segments="[{ value: matched, color: 'stroke-primary-600' }]" :total="total" />
      <p class="text-body-md text-ink">
        핵심 역량 {{ total }}개 중
        <strong class="font-semibold text-primary-600">{{ matched }}개</strong>가 내 기록에 있어요
      </p>
    </div>
    <dl class="divide-y divide-line-soft text-sm">
      <template v-if="isLoggedIn && !loading && !error">
        <div :class="ROW">
          <dt class="text-ink">
            내 적합도
            <span class="block text-xs text-ink-muted">내 기록과 NCS 역량 사전 기준</span>
          </dt>
          <dd class="shrink-0 text-right font-semibold text-ink">
            {{ score.score === null ? '미확인' : `${Math.round(score.score)}점` }}
            <span v-if="score.needsRerun" class="block text-xs font-normal text-ink-muted">
              분석 뒤에 기록이 바뀌었어요
            </span>
            <RouterLink
              v-if="score.score === null || score.needsRerun"
              class="block text-xs text-primary-600"
              :to="{ name: 'Analysis' }"
              >{{ score.needsRerun ? '다시 분석하러 가기' : '분석하러 가기' }}</RouterLink
            >
          </dd>
        </div>
        <div :class="ROW">
          <dt class="text-ink">이 직무로 한 실험</dt>
          <dd class="shrink-0 font-semibold text-ink">{{ experimentCount }}개</dd>
        </div>
      </template>
      <div v-if="openCount !== null" :class="ROW">
        <dt class="text-ink">
          열린 공고
          <span class="block text-xs text-ink-muted">fitroute 등록 공고 기준</span>
        </dt>
        <dd class="shrink-0 font-semibold text-ink">{{ openCount }}건</dd>
      </div>
    </dl>
  </BaseCard>
</template>
