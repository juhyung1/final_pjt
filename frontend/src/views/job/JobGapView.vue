<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import GapRow from '@/components/posting/GapRow.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useJobGap } from '@/features/posting/composables/useJobGap'

// S-22 경험 공백 분석. 불러오기는 useJobGap 이 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const route = useRoute()
const jobGap = useJobGap()
const { id, gap, loading, error, isEmpty } = jobGap
// 공고 상세에서 왔으면(?fromPosting=) 그 공고로 돌아가는 링크를 먼저 보여 준다. 숫자가 아니면 무시하고 직무 상세 링크만 둔다.
const fromPosting = computed(() => {
  const value = route.query.fromPosting
  return typeof value === 'string' && /^\d+$/.test(value) ? value : ''
})
const stats = computed(() => [
  { label: '기준 공고', value: `${gap.value?.postingCount ?? 0}건 (마감 포함)` },
  { label: '기록 없는 요구 역량', value: `${gap.value?.gaps.length ?? 0}개` },
  { label: '근거 있는 역량', value: `${gap.value?.evidenced.length ?? 0}개` },
])
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <div class="flex flex-wrap items-center gap-x-4">
      <BaseBackLink v-if="fromPosting" :to="{ name: 'PostingDetail', params: { id: fromPosting } }"
        >공고로 돌아가기</BaseBackLink
      >
      <BaseBackLink :to="{ name: 'JobDetail', params: { id } }">직무 상세</BaseBackLink>
    </div>

    <LoadingSwap :loading="loading && !gap" class="flex w-full flex-col gap-6">
      <template #skeleton>
        <BaseSkeletonArea class="flex flex-col gap-6">
          <div class="flex flex-col gap-2.5">
            <BaseSkeleton size-class="h-7 w-2/3 lg:h-11" />
            <BaseSkeleton size-class="h-12 w-full md:h-6 md:w-1/2" />
          </div>
          <BaseSkeleton shape="block" size-class="h-52 md:h-23" />
          <BaseSkeleton shape="block" size-class="h-112 md:h-90 lg:h-67" />
          <BaseSkeleton shape="block" size-class="h-142 md:h-82" />
        </BaseSkeletonArea>
      </template>

      <LoadError
        v-if="error"
        :message="error.status === 404 ? '직무를 찾을 수 없어요.' : error.message"
        :request-id="error.requestId"
      >
        <BaseButton v-if="error.status !== 404" variant="secondary" @click="jobGap.load">
          다시 시도
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push({ name: 'JobList' })">
          직무 비교로
        </BaseButton>
      </LoadError>

      <template v-else-if="gap">
        <BasePageHeader
          show-title
          :title="`${gap.jobRoleName} 경험 공백`"
          description="공고가 요구하는 역량 중 내 기록에 근거가 없는 것을 찾아요."
        />

        <BaseEmpty v-if="isEmpty" message="아직 요구 역량을 확인한 공고가 없어요.">
          <RouterLink
            class="text-primary-600"
            :to="{ name: 'PostingList', query: { jobRoleId: id } }"
          >
            공고 보러 가기
          </RouterLink>
        </BaseEmpty>

        <template v-else>
          <section
            class="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border border-line-card bg-surface-soft p-5"
            aria-label="요약"
          >
            <dl class="flex flex-wrap gap-x-8 gap-y-3">
              <div v-for="stat in stats" :key="stat.label" class="flex flex-col gap-1">
                <dt class="text-xs text-text-muted">{{ stat.label }}</dt>
                <dd class="font-heading text-xl text-ink">{{ stat.value }}</dd>
              </div>
            </dl>
            <BaseButton
              class="ml-auto"
              variant="secondary"
              :to="{
                name: 'PostingList',
                query: { jobRoleId: id, gapOnly: 'true', includeExpired: 'true' },
              }"
            >
              이 역량이 필요한 공고 보기
            </BaseButton>
          </section>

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

          <section class="rounded-lg border border-line-card bg-surface p-6">
            <h2 class="flex items-baseline gap-2 font-heading text-title-lg text-ink">
              기록이 없는 요구 역량
              <span class="font-body text-xs text-text-muted">공고 수가 많은 순</span>
            </h2>
            <ul v-if="gap.gaps.length" class="mt-3 flex flex-col">
              <GapRow
                v-for="item in gap.gaps"
                :key="item.competencyId"
                :item="item"
                kind="gap"
                :job-role-id="id"
                @fill="jobGap.fill"
              />
            </ul>
            <p v-else class="mt-3 text-sm text-text-muted">
              기록이 없는 요구 역량이 없어요. 모두 근거가 있어요.
            </p>
          </section>

          <section class="rounded-lg border border-line-card bg-surface p-6">
            <h2 class="flex items-baseline gap-2 font-heading text-title-lg text-ink">
              근거가 있는 역량
              <span class="font-body text-xs text-text-muted">내 기록과 연결된 역량</span>
            </h2>
            <ul v-if="gap.evidenced.length" class="mt-3 flex flex-col">
              <GapRow
                v-for="item in gap.evidenced"
                :key="item.competencyId"
                :item="item"
                kind="evidenced"
                :job-role-id="id"
              />
            </ul>
            <p v-else class="mt-3 text-sm text-text-muted">아직 근거가 확인된 역량이 없어요.</p>
          </section>
        </template>
      </template>
    </LoadingSwap>
  </div>
</template>
