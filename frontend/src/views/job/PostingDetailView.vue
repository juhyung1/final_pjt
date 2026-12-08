<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseClampText from '@/components/common/BaseClampText.vue'
import BaseHighlightText from '@/components/common/BaseHighlightText.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import MyApplicationPanel from '@/components/posting/MyApplicationPanel.vue'
import PostingActions from '@/components/posting/PostingActions.vue'
import PostingAiHelper from '@/components/posting/PostingAiHelper.vue'
import PostingHeader from '@/components/posting/PostingHeader.vue'
import PostingRequirements from '@/components/posting/PostingRequirements.vue'
import ScrapModal from '@/components/posting/ScrapModal.vue'
import ScrapSavedToast from '@/components/posting/ScrapSavedToast.vue'
import LoadError from '@/components/record/LoadError.vue'
import { usePostingDetail } from '@/features/posting/composables/usePostingDetail'
import { useScrapForm } from '@/features/posting/composables/useScrapForm'
import { requirementTerms } from '@/utils/highlightTerms'

// S-20 공고 상세(왼쪽 본문 + 오른쪽 360 사이드). 공개 화면이라 비회원도 본다.
// 불러오기는 usePostingDetail, 관심 공고 저장은 useScrapForm 이 맡는다.
const router = useRouter()
const detail = usePostingDetail()
const { id, posting, loading, error } = detail
const scrap = useScrapForm(posting, id)
const { auth } = scrap
// 본문에서 굵게 할 이름: 이 공고의 요구 역량 이름(기술명·역량명).
const bodyTerms = computed(() => requirementTerms(posting.value?.requirements ?? []))
const subtitle = computed(() =>
  posting.value ? `${posting.value.title} · ${posting.value.company}` : '',
)
</script>

<template>
  <div class="flex w-full flex-col gap-4.5">
    <BaseBackLink :to="{ name: 'PostingList' }">공고 검색</BaseBackLink>

    <LoadingSwap :loading="loading && !posting" class="flex w-full flex-col gap-4.5">
      <template #skeleton><BaseSkeletonList :count="2" item-class="h-40" /></template>

      <LoadError
        v-if="error"
        :message="error.status === 404 ? '공고를 찾을 수 없어요.' : error.message"
        :request-id="error.requestId"
      >
        <BaseButton v-if="error.status !== 404" variant="secondary" @click="detail.load">
          다시 시도
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push({ name: 'PostingList' })">
          공고 검색으로
        </BaseButton>
      </LoadError>

      <div v-else-if="posting" class="flex flex-col gap-8 lg:flex-row lg:items-start">
        <div class="flex min-w-0 flex-1 flex-col gap-6">
          <div class="flex flex-col gap-3.5">
            <PostingHeader :posting="posting" />
            <PostingActions
              :posting="posting"
              :is-saved="scrap.result.value === 'saved'"
              :link="detail.link.value"
              @save="scrap.ask"
            />
            <p v-if="!auth.isLoggedIn" class="text-sm text-ink-muted">
              로그인하면 관심 공고로 저장할 수 있어요.
            </p>
          </div>

          <BaseCard v-if="posting.body" title="주요 업무" padding="lg">
            <BaseClampText
              class="text-sm leading-relaxed break-words text-ink"
              :text="posting.body"
              preserve-lines
            >
              <BaseHighlightText :text="posting.body" :terms="bodyTerms" />
            </BaseClampText>
          </BaseCard>

          <PostingRequirements
            :groups="detail.groups.value"
            :has-requirements="detail.hasRequirements.value"
            :company="posting.company"
            :collected-at="posting.publishedAt"
          />
        </div>

        <aside
          class="flex w-full min-w-0 flex-col gap-6 lg:w-90 lg:shrink-0"
          aria-label="공고 도우미"
        >
          <MyApplicationPanel
            :key="posting.id"
            :posting-id="posting.id"
            :posting-title="posting.title"
          />
          <PostingAiHelper :posting-id="posting.id" :ready="detail.hasRequirements.value" />
        </aside>
      </div>
    </LoadingSwap>

    <ScrapModal
      v-model="scrap.isOpen.value"
      v-model:reason="scrap.form.reason"
      v-model:note="scrap.form.note"
      :subtitle="subtitle"
      :is-saving="scrap.isSaving.value"
      :error="scrap.error.value"
      :request-id="scrap.requestId.value"
      :field-errors="scrap.fieldErrors.value"
      @save="scrap.save"
    />
    <ScrapSavedToast :result="scrap.result.value" />
  </div>
</template>
