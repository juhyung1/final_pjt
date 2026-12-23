<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import type { JobRole } from '@/types/jobRole'
import { useJobFit } from '../composables/useJobFit'
import { useJobMarket } from '../composables/useJobMarket'
import JobAboutCard from './JobAboutCard.vue'
import JobCompetencyCard from './JobCompetencyCard.vue'
import JobFitCard from './JobFitCard.vue'
import JobMarketCard from './JobMarketCard.vue'

// S-18 직무 상세의 본문(12/23 순서): 하는 일 + 나와 맞는 정도 → 핵심 역량별 내 기록 → 공고에서 본 이 직무 → 다음 단계.
// 경험 공백 보기는 회원 전용이라 비회원이 누르면 라우터가 로그인 화면으로 보내고, 로그인 뒤 돌아온다.
interface Props {
  role: JobRole
}

const { role } = defineProps<Props>()
const route = useRoute()
const { auth, loading, error, load, fits, matched, score, experimentCount } = useJobFit(() => role)
const market = useJobMarket(() => role.id)
const { stats, openCount, careers } = market
const loginTo = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))
</script>

<template>
  <BasePageHeader show-title :title="role.name" :description="role.summary" />

  <div class="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
    <JobAboutCard :role="role" />
    <JobFitCard
      :is-logged-in="auth.isLoggedIn"
      :login-to="loginTo"
      :loading="loading"
      :error="error"
      :total="fits.length"
      :matched="matched"
      :score="score"
      :experiment-count="experimentCount"
      :open-count="openCount"
      @retry="load"
    />
  </div>

  <JobCompetencyCard
    :competencies="role.coreCompetencies"
    :fits="fits"
    :has-records="auth.isLoggedIn && !loading && !error"
    :job-role-id="role.id"
  />

  <JobMarketCard
    :stats="stats"
    :careers="careers"
    :open-count="openCount"
    :loading="market.loading.value"
    :error="market.error.value"
    @retry="market.load"
  />

  <section aria-label="다음 단계" class="flex flex-col items-end gap-2">
    <div class="flex flex-wrap justify-end gap-3">
      <BaseButton variant="secondary" :to="{ name: 'JobGap', params: { id: role.id } }">
        경험 공백 보기
      </BaseButton>
      <BaseButton :to="{ name: 'PostingList', query: { jobRoleId: role.id } }">
        공고 보기
      </BaseButton>
    </div>
    <p v-if="!auth.isLoggedIn" class="text-sm text-ink-muted">
      경험 공백 보기는 로그인하면 쓸 수 있어요.
    </p>
  </section>
</template>
