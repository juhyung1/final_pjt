<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseRelativeTime from '@/components/common/BaseRelativeTime.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import CoverExperiencePicker from '@/components/posting/CoverExperiencePicker.vue'
import CoverGuideCard from '@/components/posting/CoverGuideCard.vue'
import CoverJobStatus from '@/components/posting/CoverJobStatus.vue'
import CoverMissingList from '@/components/posting/CoverMissingList.vue'
import CoverPaper from '@/components/posting/CoverPaper.vue'
import CoverPostingBar from '@/components/posting/CoverPostingBar.vue'
import CoverQuestionTabs from '@/components/posting/CoverQuestionTabs.vue'
import CoverReviewSide from '@/components/posting/CoverReviewSide.vue'
import CoverRewriteCard from '@/components/posting/CoverRewriteCard.vue'
import CoverWriteSide from '@/components/posting/CoverWriteSide.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useCoverGuide } from '@/features/posting/composables/useCoverGuide'
import { useCoverPage } from '@/features/posting/composables/useCoverPage'
import { useCoverReviewFlow } from '@/features/posting/composables/useCoverReviewFlow'
import { useCoverWorkspace } from '@/features/posting/composables/useCoverWorkspace'
import { requirementTerms } from '@/utils/highlightTerms'

// S-35 자기소개서 초안·첨삭(C안, 12/23): 왼쪽 글 한 장(CoverPaper), 오른쪽 좁은 칸에는 지금 할 일 하나, 훑어볼 것(쓸 경험·글의 구조·빠진 요구)은 글 아래 가로.
// 공고는 useCoverPage, 글과 AI 요청은 useCoverWorkspace, 첨삭 처리와 버전은 useCoverReviewFlow 가 맡는다.
const router = useRouter()
const page = useCoverPage()
const { postingId, posting, loading, loadError, hasRequirements, aiJobId } = page
const work = useCoverWorkspace(postingId, aiJobId, page.alignTab)
// 첨삭 상태는 문항별로 이 화면이 가진다(문항을 오가도 기록 유지).
const reviewFlow = useCoverReviewFlow({
  text: work.text,
  setText: work.setTextKeepReview,
  suggestions: work.suggestions,
  claims: work.claims,
  key: work.reviewKey,
})
watch(
  () => (work.isReviewed.value ? work.reviewKey.value : null),
  (key) => key !== null && reviewFlow.ensure(),
  { immediate: true },
)
// 글의 구조 진단과 보완 답변, 다시 쓴 글(12/23).
const guide = useCoverGuide(work, reviewFlow)
const { checks: guideChecks, isReplaced, rewritten } = guide
// 첨삭 결과가 있을 때만 형광펜·비교를 보인다. 없거나 다시 받는 동안은 쓰는 상태다.
const view = computed(() => (work.isReviewed.value ? reviewFlow.view.value : 'write'))
const isComparing = computed(() => view.value !== 'write' && rewritten.value !== null)
const side = useTemplateRef<{ reveal: () => void; openQuestion: (key: string) => void }>('side')
function openMark(id: string) {
  reviewFlow.open(id)
  side.value?.reveal()
}
// 첨삭 글에서 굵게 할 이름: 공고의 요구 역량 + AI 결과가 가리킨 역량.
const terms = computed(() => [
  ...requirementTerms(posting.value?.requirements ?? []),
  ...work.resultTerms.value,
])
// 서버 저장(12/23): 위의 "저장"은 쓰던 그대로, 첨삭 뒤의 "최종본 저장"은 모든 문항을 채웠으면 최종본으로 남긴다.
const { saving, error: saveError, conflictOpen, savedAt, isDirty } = work.saved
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
const isBusy = computed(() => work.isBusy(work.selected.value))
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
      <BaseSkeleton size-class="h-11 w-48" />
      <BaseSkeleton size-class="h-34 w-full md:h-16" />
      <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
        <BaseSkeleton shape="block" size-class="h-151 md:h-132 lg:min-w-0 lg:flex-1" />
        <BaseSkeleton shape="block" size-class="h-37 lg:w-85 lg:shrink-0" />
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
      <BasePageHeader title="자기소개서" show-title>
        <BaseButton
          variant="secondary"
          :loading="saving"
          loading-text="저장 중"
          :disabled="!isDirty"
          @click="saveNow"
          >저장</BaseButton
        >
      </BasePageHeader>
      <p v-if="saveError" role="alert" class="text-sm text-danger-ink">{{ saveError }}</p>
      <div
        class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ink pb-3"
      >
        <CoverPostingBar
          :posting-id="postingId"
          :label="label"
          :loaded-posting-id="posting.id"
          :source-url="posting.sourceUrl"
        />
        <CoverQuestionTabs :key="`${postingId}-${aiJobId}`" :work="work" />
      </div>

      <p
        v-if="!hasRequirements"
        class="rounded-row bg-chip-neutral px-4 py-3 text-sm text-ink"
        role="status"
      >
        요구 역량을 검수하고 있는 공고라 아직 쓸 수 없어요.
      </p>

      <DraftNotice v-if="work.draftRestored.value" @discard="work.discardDraft" />
      <!-- 저장 상태는 늘 높이가 있는 이 줄에 둔다: 제목 줄에 두면 좁은 화면에서 줄이 바뀌어 쓰는 동안 글이 밀린다 -->
      <div class="-my-3 flex min-h-5 items-center justify-between gap-3">
        <p class="text-xs text-text-muted">
          <template v-if="isDirty">저장하지 않은 내용이 있어요</template>
          <template v-else-if="savedAt">저장됨 · <BaseRelativeTime :value="savedAt" /></template>
        </p>
        <DraftSavedStatus :saved-at="work.draftSavedAt.value" />
      </div>

      <BaseConfirm
        v-model="conflictOpen"
        title="먼저 저장한 글이 있어요"
        message="이 공고에 이미 저장한 자소서가 있어요. 지금 화면의 글로 바꿀까요? 바꾸면 먼저 저장한 글은 사라져요."
        confirm-label="지금 글로 바꾸기"
        danger
        :loading="saving"
        loading-text="저장 중"
        :error="saveError"
        @confirm="overwrite"
      />

      <!-- 다시 쓴 글은 화면 너비를 다 써서 내 글과 나란히 확인한다 -->
      <CoverRewriteCard
        v-if="isComparing && rewritten"
        :key="work.reviewKey.value"
        :question="work.question.value"
        :text="work.text.value"
        :answer="rewritten"
        @accept="guide.accept"
        @dismiss="guide.dismiss"
      />
      <!-- 오른쪽 칸에는 지금 할 일 하나만 두고, 훑어볼 것은 글 아래에 가로로 둔다(오른쪽만 길어지지 않게).
           좁은 화면에서는 글 → 할 일 → 훑어볼 것 순서다 -->
      <div
        v-else
        class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-y-4"
      >
        <CoverPaper
          :work="work"
          :flow="reviewFlow"
          :view="view"
          :is-busy="isBusy"
          @mark="openMark"
          @save-final="saveFinal"
        />
        <section class="flex min-w-0 flex-col gap-3 lg:row-span-2" aria-label="첨삭">
          <CoverJobStatus :work="work" kind="review" />
          <CoverWriteSide v-if="view === 'write'" :work="work" :is-busy="isBusy" />
          <template v-else>
            <CoverJobStatus :work="work" kind="rewrite" />
            <CoverReviewSide
              :key="work.reviewKey.value"
              ref="side"
              :guide="guide"
              :flow="reviewFlow"
              :terms="terms"
            />
          </template>
        </section>
        <div class="flex min-w-0 flex-col gap-4">
          <CoverExperiencePicker v-if="view === 'write'" :work="work" />
          <template v-else>
            <CoverGuideCard
              v-if="guideChecks.length && !isReplaced"
              :guide="guide"
              @open="side?.openQuestion($event)"
            />
            <CoverMissingList :missing="work.missing.value" :text="work.text.value" />
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
