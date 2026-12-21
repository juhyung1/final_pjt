<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import CoverDraftPanel from '@/components/posting/CoverDraftPanel.vue'
import CoverInputPanel from '@/components/posting/CoverInputPanel.vue'
import CoverReviewFlow from '@/components/posting/CoverReviewFlow.vue'
import CoverReviewPanel from '@/components/posting/CoverReviewPanel.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useCoverPage } from '@/features/posting/composables/useCoverPage'
import { useCoverReviewFlow } from '@/features/posting/composables/useCoverReviewFlow'
import { useCoverWorkspace } from '@/features/posting/composables/useCoverWorkspace'
import { requirementTerms } from '@/utils/highlightTerms'

// S-35 자기소개서 초안·첨삭(Figma 프레임 이름은 S-32): 왼쪽 입력 · 가운데 초안 · 오른쪽 첨삭 세 칸. 공고는 useCoverPage, AI 요청과 결과는 useCoverWorkspace 가 맡는다.
const router = useRouter()
const page = useCoverPage()
const { postingId, posting, loading, loadError, hasRequirements, aiJobId } = page
const work = useCoverWorkspace(postingId, aiJobId, page.alignTab)
// 첨삭 단계 상태는 문항별로 이 화면이 가진다(문항을 오가거나 제안 없는 문항에서 컴포넌트가 사라져도 기록 유지).
const reviewFlow = useCoverReviewFlow(
  work.text,
  work.setTextKeepReview,
  work.suggestions,
  work.selected,
  work.review,
)
// 첨삭 글에서 굵게 할 이름: 공고의 요구 역량 + AI 결과가 가리킨 역량.
const terms = computed(() => [
  ...requirementTerms(posting.value?.requirements ?? []),
  ...work.resultTerms.value,
])
const label = computed(() =>
  posting.value ? `${posting.value.company} · ${posting.value.title}` : '',
)
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BaseBackLink :to="{ name: 'PostingDetail', params: { id: postingId } }"
      >공고 상세</BaseBackLink
    >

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
      <BasePageHeader
        title="자기소개서 초안"
        description="공고와 내 경험 기록으로 초안을 만들고, 문장별 근거 확인과 고칠 제안을 받아요."
      />

      <p
        v-if="!hasRequirements"
        class="rounded-row bg-chip-neutral px-4 py-3 text-sm text-ink"
        role="status"
      >
        요구 역량을 검수하고 있는 공고라 아직 쓸 수 없어요.
      </p>

      <DraftNotice v-if="work.draftRestored.value" @discard="work.discardDraft" />
      <DraftSavedStatus class="self-end" :saved-at="work.draftSavedAt.value" />

      <div class="flex flex-wrap items-center gap-2" aria-label="자기소개서 문항 선택">
        <template v-for="(_, index) in work.questions.value" :key="index">
          <BaseButton
            :variant="work.selected.value === index ? 'primary' : 'secondary'"
            size="sm"
            :disabled="work.draftBusy.value || work.reviewBusy.value"
            :aria-pressed="work.selected.value === index"
            @click="work.selected.value = index"
            >문항 {{ index + 1 }}</BaseButton
          >
        </template>
        <BaseButton
          v-if="work.questions.value.length < 3"
          variant="secondary"
          size="sm"
          :disabled="work.draftBusy.value || work.reviewBusy.value"
          @click="work.addQuestion"
          >문항 추가</BaseButton
        >
        <BaseButton
          v-if="work.questions.value.length > 1"
          variant="ghost"
          size="sm"
          :disabled="work.draftBusy.value || work.reviewBusy.value"
          @click="work.removeQuestion(work.selected.value)"
          >현재 문항 삭제</BaseButton
        >
      </div>

      <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
        <CoverInputPanel
          v-model:question="work.question.value"
          :posting-id="postingId"
          :posting-label="label"
          :source-url="posting.sourceUrl"
          :limit="work.limit.value"
          :choices="work.choices.value"
          :excluded="work.excluded.value"
          :is-busy="work.draftBusy.value || work.reviewBusy.value"
          :error="work.formError.value"
          @toggle="work.toggleExperience"
          @submit="work.requestDraft()"
        />
        <CoverDraftPanel
          v-model:text="work.text.value"
          :limit="work.limit.value"
          :status="work.draftJob.status.value"
          :status-error="work.statusError(work.draftJob)"
          :blocking="work.blockingOf(work.draftJob)"
          :is-busy="work.draftBusy.value || work.reviewBusy.value"
          :review-busy="work.reviewBusy.value"
          :has-draft="work.draft.value !== null"
          :has-ungrounded="work.hasUngrounded.value"
          :review-done="work.reviewJob.status.value === 'succeeded'"
          :claim-count="work.claims.value.length"
          :unsupported-skills="work.unsupportedSkills.value"
          :copied="work.copied.value"
          error=""
          @review="work.requestReview()"
          @regenerate="work.requestDraft(true)"
          @retry="work.draftJob.retry()"
          :resumable="work.draftJob.stoppedWaiting.value"
          @cancel="work.draftJob.cancel()"
          @resume="work.draftJob.resume()"
          @copy="work.copy"
        />
        <CoverReviewPanel
          :claims="work.claims.value"
          :suggestions="work.suggestions.value"
          :apply-error="work.formError.value"
          :status="work.reviewJob.status.value"
          :status-error="work.statusError(work.reviewJob)"
          :blocking="work.blockingOf(work.reviewJob)"
          :terms="terms"
          @retry="work.reviewJob.retry()"
          :resumable="work.reviewJob.stoppedWaiting.value"
          @cancel="work.reviewJob.cancel()"
          @resume="work.reviewJob.resume()"
        />
      </div>
      <CoverReviewFlow
        v-if="work.reviewJob.status.value === 'succeeded' && work.suggestions.value.length"
        :text="work.text.value"
        :suggestions="work.suggestions.value"
        :limit="work.limit.value"
        :flow="reviewFlow"
        :can-save="work.canPersist.value"
      />
    </template>
  </div>
</template>
