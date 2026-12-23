<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseRelativeTime from '@/components/common/BaseRelativeTime.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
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
  work.reviewKey,
)
// 첨삭 글에서 굵게 할 이름: 공고의 요구 역량 + AI 결과가 가리킨 역량.
const terms = computed(() => [
  ...requirementTerms(posting.value?.requirements ?? []),
  ...work.resultTerms.value,
])
// 서버 저장(12/23): 위의 "저장"은 쓰던 그대로, 마무리의 "최종본 저장"은 모든 문항을 채웠으면 최종본으로 남긴다.
const { saving, error: saveError, conflictOpen, savedAt, isDirty, isFinalSaved } = work.saved
const { ready } = work
let isFinalAsked = false
async function saveNow() {
  isFinalAsked = false
  await work.saved.save()
}
async function saveFinal() {
  isFinalAsked = true
  const markFinal = reviewFlow.prepareFinal()
  if (await work.saved.save(true)) markFinal()
}
async function overwrite() {
  const markFinal = isFinalAsked ? reviewFlow.prepareFinal() : null
  if (await work.saved.overwrite()) markFinal?.()
}
// 문항 삭제: 쓴 내용이 있는 문항만 화면 안 확인창(BaseConfirm)으로 한 번 더 묻고, 빈 문항은 바로 지운다.
const deleteIndex = ref<number | null>(null)
const confirmOpen = computed({
  get: () => deleteIndex.value !== null,
  set: (open: boolean) => {
    if (!open) deleteIndex.value = null
  },
})
// 공고나 알림 작업이 바뀌면(뒤로 가기 등으로 화면이 재사용될 때) 열려 있던 삭제 확인은 닫는다. 안 닫으면 다른 공고의 문항이 지워진다.
watch([postingId, aiJobId], () => {
  deleteIndex.value = null
})
function askRemove(index: number) {
  const q = work.questions.value[index]
  if (q && (q.question.trim() || q.text.trim())) deleteIndex.value = index
  else work.removeQuestion(index)
}
function confirmRemove() {
  if (deleteIndex.value !== null) work.removeQuestion(deleteIndex.value)
  deleteIndex.value = null
}
const isBusy = computed(() => work.isBusy(work.selected.value))
const isReviewing = computed(() =>
  ['pending', 'running'].includes(work.reviewJob.value.status.value),
)
const label = computed(() =>
  posting.value ? `${posting.value.company} · ${posting.value.title}` : '',
)
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <nav class="flex flex-wrap items-center gap-x-4" aria-label="이전 화면">
      <BaseBackLink :to="{ name: 'PostingDetail', params: { id: postingId } }"
        >공고 상세</BaseBackLink
      >
      <BaseBackLink :to="{ name: 'CoverLetterList' }">자소서 목록</BaseBackLink>
    </nav>

    <BaseSkeletonArea
      v-if="(loading && !posting) || (posting && !ready)"
      class="flex flex-col gap-6"
    >
      <BaseSkeleton size-class="mb-10 h-27 w-2/3 md:h-11" />
      <BaseSkeleton size-class="h-9 w-40" />
      <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
        <BaseSkeleton shape="block" size-class="h-178 md:h-137 lg:h-167 lg:w-85 lg:shrink-0" />
        <BaseSkeleton
          shape="block"
          size-class="h-126 w-86 max-w-full md:h-119 lg:h-124 lg:w-auto lg:min-w-0 lg:flex-1"
        />
        <div class="flex w-full flex-col gap-3 lg:w-90 lg:shrink-0">
          <BaseSkeleton size-class="h-6 w-12" />
          <BaseSkeleton size-class="h-12 w-full" />
        </div>
      </div>
    </BaseSkeletonArea>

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
      >
        <p v-if="isDirty" class="text-xs text-text-muted">저장하지 않은 내용이 있어요</p>
        <p v-else-if="savedAt" class="text-xs text-text-muted">
          저장됨 · <BaseRelativeTime :value="savedAt" />
        </p>
        <BaseButton
          variant="secondary"
          :loading="saving"
          loading-text="저장 중…"
          :disabled="!isDirty"
          @click="saveNow"
          >저장</BaseButton
        >
      </BasePageHeader>
      <p v-if="saveError" role="alert" class="text-sm text-danger-ink">{{ saveError }}</p>

      <p
        v-if="!hasRequirements"
        class="rounded-row bg-chip-neutral px-4 py-3 text-sm text-ink"
        role="status"
      >
        요구 역량을 검수하고 있는 공고라 아직 쓸 수 없어요.
      </p>

      <DraftNotice v-if="work.draftRestored.value" @discard="work.discardDraft" />
      <DraftSavedStatus :saved-at="work.draftSavedAt.value" />

      <div class="flex flex-wrap items-center gap-2" aria-label="자기소개서 문항 선택">
        <span
          v-for="(cell, index) in work.cells.value"
          :key="cell.id"
          class="inline-flex items-center"
        >
          <BaseButton
            :variant="work.selected.value === index ? 'primary' : 'secondary'"
            size="sm"
            :aria-pressed="work.selected.value === index"
            @click="work.selected.value = index"
            >문항 {{ index + 1 }}{{ work.isBusy(index) ? ' · AI 작업 중' : '' }}</BaseButton
          >
          <BaseCloseButton
            v-if="work.questions.value.length > 1"
            :label="`문항 ${index + 1} 삭제`"
            :disabled="work.isBusy(index)"
            @click="askRemove(index)"
          />
        </span>
        <BaseButton
          v-if="work.questions.value.length < 3"
          variant="secondary"
          size="sm"
          @click="work.addQuestion"
          >문항 추가</BaseButton
        >
      </div>

      <BaseConfirm
        v-model="confirmOpen"
        title="문항 삭제"
        :message="`문항 ${(deleteIndex ?? 0) + 1}과 작성한 글을 삭제할까요?`"
        confirm-label="삭제"
        danger
        @confirm="confirmRemove"
      />
      <BaseConfirm
        v-model="conflictOpen"
        title="먼저 저장한 글이 있어요"
        message="이 공고에 이미 저장한 자소서가 있어요. 지금 화면의 글로 바꿀까요? 바꾸면 먼저 저장한 글은 사라져요."
        confirm-label="지금 글로 바꾸기"
        danger
        :loading="saving"
        loading-text="저장 중…"
        :error="saveError"
        @confirm="overwrite"
      />

      <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
        <CoverInputPanel
          v-model:question="work.question.value"
          :posting-id="postingId"
          :posting-label="label"
          :loaded-posting-id="posting.id"
          :source-url="posting.sourceUrl"
          :limit="work.limit.value"
          :choices="work.choices.value"
          :excluded="work.excluded.value"
          :is-busy="isBusy"
          :error="work.formError.value"
          @toggle="work.toggleExperience"
          @submit="work.requestDraft()"
        />
        <CoverDraftPanel
          v-model:text="work.text.value"
          :limit="work.limit.value"
          :status="work.draftJob.value.status.value"
          :status-error="work.statusError(work.draftJob.value)"
          :blocking="work.blockingOf(work.draftJob.value)"
          :is-busy="isBusy"
          :review-busy="isReviewing"
          :has-draft="work.draft.value !== null"
          :has-ungrounded="work.hasUngrounded.value"
          :review-done="work.reviewJob.value.status.value === 'succeeded'"
          :claim-count="work.claims.value.length"
          :unsupported-skills="work.unsupportedSkills.value"
          :copied="work.copied.value"
          error=""
          @review="work.requestReview()"
          @regenerate="work.requestDraft(true)"
          @retry="work.draftJob.value.retry()"
          :resumable="work.draftJob.value.stoppedWaiting.value"
          @cancel="work.draftJob.value.cancel()"
          @resume="work.draftJob.value.resume()"
          @copy="work.copy"
        />
        <CoverReviewPanel
          :claims="work.claims.value"
          :suggestions="work.suggestions.value"
          :apply-error="work.formError.value"
          :status="work.reviewJob.value.status.value"
          :status-error="work.statusError(work.reviewJob.value)"
          :blocking="work.blockingOf(work.reviewJob.value)"
          :terms="terms"
          @retry="work.reviewJob.value.retry()"
          :resumable="work.reviewJob.value.stoppedWaiting.value"
          @cancel="work.reviewJob.value.cancel()"
          @resume="work.reviewJob.value.resume()"
        />
      </div>
      <CoverReviewFlow
        v-if="work.reviewJob.value.status.value === 'succeeded' && work.suggestions.value.length"
        :text="work.text.value"
        :suggestions="work.suggestions.value"
        :limit="work.limit.value"
        :flow="reviewFlow"
        :saving="saving"
        :final-saved="isFinalSaved"
        @save="saveFinal"
      />
    </template>
  </div>
</template>
