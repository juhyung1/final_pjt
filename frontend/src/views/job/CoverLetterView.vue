<script setup lang="ts">
import { useRouter } from 'vue-router'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import CoverDraftResult from '@/components/posting/CoverDraftResult.vue'
import CoverQuestionForm from '@/components/posting/CoverQuestionForm.vue'
import CoverReviewResult from '@/components/posting/CoverReviewResult.vue'
import CoverTabs from '@/components/posting/CoverTabs.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useCoverJobs } from '@/features/posting/composables/useCoverJobs'
import { useCoverPage } from '@/features/posting/composables/useCoverPage'

// S-35 공고 맞춤 자소서 초안·첨삭. 공고·탭은 useCoverPage, AI 요청과 결과는 useCoverJobs 가 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const page = useCoverPage()
const { postingId, posting, loading, loadError, hasRequirements, isReview } = page
const cover = useCoverJobs(postingId, isReview, page.selectTab)
const { questions, formError, job, isBusy, blocking, statusError, draft, review } = cover
</script>

<template>
  <div class="mx-auto flex w-full max-w-260 flex-col gap-4">
    <nav aria-label="이동">
      <RouterLink
        class="text-body-sm text-primary"
        :to="{ name: 'PostingDetail', params: { id: postingId } }"
      >
        ← 공고로 돌아가기
      </RouterLink>
    </nav>

    <div v-if="loading && !posting" class="flex justify-center p-10"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="loadError"
      :message="loadError.status === 404 ? '공고를 찾을 수 없어요.' : loadError.message"
      :request-id="loadError.requestId"
    >
      <BaseButton v-if="loadError.status !== 404" variant="secondary" @click="page.load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'PostingList' })">
        공고 검색으로
      </BaseButton>
    </LoadError>

    <template v-else-if="posting">
      <header class="flex flex-col gap-1">
        <p class="text-body-sm text-ink-muted">{{ posting.company }}</p>
        <h1 class="font-heading text-title-md font-bold break-words text-ink">
          {{ posting.title }} 자소서
        </h1>
        <p class="text-body-sm text-ink-muted">
          이 공고의 요구 역량과 내 경험 기록으로 자소서 초안을 만들거나, 내가 쓴 글을 첨삭받아요.
          다른 사람의 자소서는 쓰지 않고, 내 경험에 없는 사실은 만들지 않아요.
        </p>
      </header>

      <p
        v-if="!hasRequirements"
        class="rounded-row bg-chip-neutral px-4 py-3 text-body-sm text-ink"
        role="status"
      >
        요구 역량을 검수하고 있는 공고라 아직 쓸 수 없어요.
      </p>

      <CoverTabs :is-review="isReview" @select="page.selectTab" />

      <div
        id="panel"
        class="grid grid-cols-1 items-start gap-4 md:grid-cols-2"
        role="tabpanel"
        :aria-labelledby="isReview ? 'tab-review' : 'tab-draft'"
      >
        <CoverQuestionForm
          v-model:questions="questions"
          :is-review="isReview"
          :is-busy="isBusy"
          :has-requirements="hasRequirements"
          :form-error="formError"
          @add="cover.addQuestion"
          @remove="cover.removeQuestion"
          @submit="cover.submit()"
        />

        <div class="flex min-w-0 flex-col gap-3">
          <p
            v-if="blocking"
            class="rounded-row bg-chip-neutral p-3 text-body-sm text-ink"
            role="alert"
          >
            {{ blocking }}
            <RouterLink
              v-if="job.error.value?.code === 'COVER_EXPERIENCE_EMPTY'"
              class="text-primary"
              :to="{ name: 'ExperienceNew' }"
            >
              경험 기록하기
            </RouterLink>
          </p>
          <AiStatus v-else :status="job.status.value" :error="statusError" @retry="job.retry()">
            자소서 도우미가 안 돼도 공고와 내 경험 기록은 그대로 볼 수 있어요.
          </AiStatus>

          <CoverDraftResult
            v-if="!isReview && draft"
            :draft="draft"
            :requirements="cover.draftRequirements.value"
            :is-busy="isBusy"
            :copied="cover.copied.value"
            @copy="cover.copyAnswer"
            @move-to-review="cover.moveToReview"
            @retry="cover.submit(true)"
          />
          <CoverReviewResult
            v-if="isReview && review"
            :review="review"
            :is-busy="isBusy"
            @retry="cover.submit(true)"
          />
        </div>
      </div>
    </template>
  </div>
</template>
