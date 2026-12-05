<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import JobBaselineCard from '@/components/posting/JobBaselineCard.vue'
import JobOverviewCards from '@/components/posting/JobOverviewCards.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useJobDetail } from '@/features/posting/composables/useJobDetail'

// S-18 직무 상세. 불러오기·기준선·이동은 useJobDetail 이 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const detail = useJobDetail()
const { auth, role, loading, error, baseline, baselineLoading, baselineError, loginTo } = detail
</script>

<template>
  <div class="mx-auto flex w-full max-w-180 flex-col gap-4">
    <nav aria-label="이동">
      <RouterLink class="text-body-sm text-primary" :to="{ name: 'JobList' }"
        >← 직무 목록</RouterLink
      >
    </nav>

    <div v-if="loading && !role" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '직무를 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="detail.load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'JobList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <template v-else-if="role">
      <header class="flex flex-col gap-1">
        <h1 class="font-heading text-display font-bold text-ink">{{ role.name }}</h1>
        <p v-if="detail.sourceSummary.value" class="text-body-sm text-ink-muted">
          {{ detail.sourceSummary.value }}
        </p>
        <p v-if="role.summary" class="mt-2 text-ink">{{ role.summary }}</p>
      </header>

      <JobOverviewCards :role="role" />

      <JobBaselineCard
        :is-logged-in="auth.isLoggedIn"
        :login-to="loginTo"
        :baseline="baseline"
        :loading="baselineLoading"
        :error="baselineError"
        @retry="detail.loadBaseline"
      />

      <BaseCard title="출처·기준일">
        <ul v-if="role.sources.length" class="flex flex-col gap-2">
          <li
            v-for="s in role.sources"
            :key="s.name"
            class="flex flex-wrap justify-between gap-x-3 gap-y-1"
          >
            <span class="text-ink">{{ s.name }}</span>
            <span class="text-ink-muted">
              {{ s.baseDate ? `기준일 ${s.baseDate}` : '기준일 확인 중' }}
            </span>
          </li>
        </ul>
        <p v-else class="text-ink-muted">출처 정보가 아직 없어요.</p>
        <p class="text-body-sm text-ink-muted">
          공공데이터(NCS)와 커리어넷 정보를 바탕으로 보여 줘요. 실제 채용 요건과 다를 수 있어요.
        </p>
      </BaseCard>

      <section aria-label="다음 단계">
        <div class="flex flex-wrap gap-2">
          <BaseButton @click="detail.goPostings">공고 보기</BaseButton>
          <BaseButton variant="secondary" @click="detail.goGap">경험 공백 보기</BaseButton>
          <BaseButton variant="secondary" @click="detail.goExperiment">
            이 직무 실험 제안
          </BaseButton>
        </div>
        <p v-if="!auth.isLoggedIn" class="mt-2 text-body-sm text-ink-muted">
          경험 공백 보기와 실험 제안은 로그인하면 쓸 수 있어요.
        </p>
      </section>
    </template>
  </div>
</template>
