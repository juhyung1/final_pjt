<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import JobBaselineCard from '@/components/posting/JobBaselineCard.vue'
import JobOverviewCards from '@/components/posting/JobOverviewCards.vue'
import LoadError from '@/components/record/LoadError.vue'
import { hasCareernetContent, jobSourceNote } from '@/features/posting/jobRoleCards'
import { useJobDetail } from '@/features/posting/composables/useJobDetail'

// S-18 직무 상세. 불러오기·기준선·이동은 useJobDetail 이 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const detail = useJobDetail()
const sourceNames = computed(() => detail.role.value?.sources.map((s) => s.name).join(' · ') ?? '')
const latestDate = computed(
  () =>
    [...(detail.role.value?.sources ?? [])]
      .map((s) => s.baseDate ?? '')
      .sort()
      .at(-1) ?? '',
)
const { auth, role, loading, error, baseline, baselineLoading, baselineError, loginTo } = detail
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BaseBackLink :to="{ name: 'JobList' }">직무 비교</BaseBackLink>

    <LoadingSwap :loading="loading && !role" class="flex w-full flex-col gap-6">
      <template #skeleton>
        <BaseSkeletonArea class="flex flex-col gap-6">
          <div class="flex flex-col gap-3">
            <BaseSkeleton size-class="h-7 w-48 lg:h-11" />
            <BaseSkeleton size-class="h-20 w-3/4 md:h-7" />
          </div>
          <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
            <div class="flex min-w-0 flex-1 flex-col gap-6">
              <BaseSkeleton shape="block" size-class="h-114 md:h-94" />
              <BaseSkeleton shape="block" size-class="h-51.5 md:h-46" />
            </div>
            <BaseSkeleton
              shape="block"
              size-class="h-140 md:h-130.5 lg:h-140 lg:w-100 lg:shrink-0"
            />
          </div>
          <BaseSkeleton size-class="h-25 w-full self-end md:h-11 md:w-100" />
          <BaseSkeleton shape="block" size-class="h-67 md:h-49.5" />
        </BaseSkeletonArea>
      </template>

      <LoadError
        v-if="error"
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
        <div class="flex flex-col gap-3">
          <BasePageHeader show-title :title="role.name" :description="role.summary" />
          <p v-if="sourceNames" class="flex flex-wrap gap-2">
            <span
              class="rounded-chip bg-chip-neutral px-2.5 py-1 text-xs font-semibold wrap-anywhere text-ink-soft"
            >
              출처 {{ sourceNames }}
            </span>
            <BaseChip v-if="latestDate" tone="neutral">기준일 {{ latestDate }}</BaseChip>
          </p>
        </div>

        <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
          <div class="flex min-w-0 flex-1 flex-col gap-6">
            <JobOverviewCards :role="role" />
          </div>
          <div class="w-full lg:w-100 lg:shrink-0">
            <JobBaselineCard
              :is-logged-in="auth.isLoggedIn"
              :login-to="loginTo"
              :baseline="baseline"
              :loading="baselineLoading"
              :error="baselineError"
              @retry="detail.loadBaseline"
            />
          </div>
        </div>

        <section aria-label="다음 단계" class="flex flex-col items-end gap-2">
          <div class="flex flex-wrap justify-end gap-3">
            <BaseButton variant="ghost" @click="detail.goExperiment">이 직무 실험 제안</BaseButton>
            <BaseButton variant="secondary" @click="detail.goGap">경험 공백 보기</BaseButton>
            <BaseButton @click="detail.goPostings">공고 보기</BaseButton>
          </div>
          <p v-if="!auth.isLoggedIn" class="text-sm text-ink-muted">
            경험 공백 보기와 실험 제안은 로그인하면 쓸 수 있어요.
          </p>
        </section>

        <BaseCard v-if="role.sources.length" title="출처·기준일" padding="md" gap="tight">
          <ul class="flex flex-col gap-2 text-sm wrap-anywhere">
            <li
              v-for="s in role.sources"
              :key="s.name"
              class="flex flex-wrap justify-between gap-x-3 gap-y-1"
            >
              <span class="text-ink">{{ s.name }}</span>
              <span class="text-text-muted">
                {{ s.baseDate ? `기준일 ${s.baseDate}` : '기준일 확인 중' }}
              </span>
            </li>
          </ul>
          <p class="text-xs text-text-muted">
            {{ jobSourceNote(hasCareernetContent(role.careernet)) }}
          </p>
        </BaseCard>
      </template>
    </LoadingSwap>
  </div>
</template>
