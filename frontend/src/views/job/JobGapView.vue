<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import GapRow from '@/components/posting/GapRow.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useJobGap } from '@/features/posting/composables/useJobGap'

// S-22 경험 공백 분석. 불러오기는 useJobGap 이 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const jobGap = useJobGap()
const { id, gap, loading, error, isEmpty } = jobGap
</script>

<template>
  <div class="mx-auto flex w-full max-w-180 flex-col gap-4">
    <nav aria-label="이동">
      <RouterLink class="text-sm text-primary-600" :to="{ name: 'JobDetail', params: { id } }">
        ← 직무 상세
      </RouterLink>
    </nav>

    <div v-if="loading && !gap" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '직무를 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="jobGap.load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'JobList' })">
        직무 목록으로
      </BaseButton>
    </LoadError>

    <template v-else-if="gap">
      <header class="flex flex-col gap-1">
        <h1 class="font-heading text-display font-bold text-ink">경험 공백 분석</h1>
        <p class="font-semibold text-ink">{{ gap.jobRoleName }}</p>
        <p class="text-sm text-ink-muted">기준 공고 {{ gap.postingCount }}건 (마감 포함)</p>
      </header>

      <BaseEmpty v-if="isEmpty" message="아직 요구 역량을 확인한 공고가 없어요.">
        <RouterLink
          class="text-primary-600"
          :to="{ name: 'PostingList', query: { jobRoleId: id } }"
        >
          공고 보러 가기
        </RouterLink>
      </BaseEmpty>

      <template v-else>
        <p
          v-if="!gap.hasExperience"
          class="rounded-row bg-primary-50 px-4 py-3 break-words text-primary-800"
          role="status"
        >
          아직 기록이 없어서 모두 공백이에요.
          <RouterLink class="text-primary-800 underline" :to="{ name: 'ExperienceNew' }">
            경험 기록하러 가기
          </RouterLink>
        </p>

        <BaseCard title="기록이 없는 요구 역량">
          <ul v-if="gap.gaps.length" class="flex flex-col gap-2">
            <GapRow
              v-for="item in gap.gaps"
              :key="item.competencyId"
              :item="item"
              kind="gap"
              :job-role-id="id"
              @fill="jobGap.fill"
            />
          </ul>
          <p v-else class="text-ink-muted">기록이 없는 요구 역량이 없어요. 모두 근거가 있어요.</p>
        </BaseCard>

        <BaseCard title="근거가 있는 역량">
          <ul v-if="gap.evidenced.length" class="flex flex-col gap-2">
            <GapRow
              v-for="item in gap.evidenced"
              :key="item.competencyId"
              :item="item"
              kind="evidenced"
              :job-role-id="id"
            />
          </ul>
          <p v-else class="text-ink-muted">아직 근거가 확인된 역량이 없어요.</p>
        </BaseCard>
      </template>
    </template>
  </div>
</template>
