<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LiveNotice from '@/components/posting/LiveNotice.vue'
import LivePostingBody from '@/components/posting/LivePostingBody.vue'
import LivePostingHeader from '@/components/posting/LivePostingHeader.vue'
import ScrapSavedToast from '@/components/posting/ScrapSavedToast.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useLivePostingDetail } from '@/features/posting/composables/useLivePostingDetail'

// 실시간 공공기관 공고 상세(/postings/live/:id). 등록 공고 상세(S-20)와 같은 틀이고 하트·저장 토스트를 함께 쓴다.
// 요구 역량·AI 도우미·자기소개서·지원 상태는 등록 공고에만 있다.
const router = useRouter()
const detail = useLivePostingDetail()
const { posting, loading, error } = detail

const LIST = { name: 'PostingList', query: { tab: 'live' } }
</script>

<template>
  <div class="flex w-full flex-col gap-4.5">
    <BaseBackLink :to="LIST">공고 검색</BaseBackLink>

    <LoadingSwap :loading="loading && !posting" class="flex w-full flex-col gap-4.5">
      <template #skeleton><BaseSkeletonList :count="2" item-class="h-40" /></template>

      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton v-if="error.status !== 404" variant="secondary" @click="detail.load">
          다시 시도
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push(LIST)">실시간 공고 목록으로</BaseButton>
      </LoadError>

      <div v-else-if="posting" class="flex flex-col gap-6 xl:px-8 2xl:px-16">
        <LivePostingHeader :posting="posting" />
        <LiveNotice v-if="posting.fromSavedCopy">
          지금은 채용 목록에 없는 공고예요. 마감됐거나 내려갔을 수 있어요. 관심 공고로 저장할 때의
          내용을 보여 드려요.
        </LiveNotice>
        <LiveNotice v-else-if="posting.stale">
          최신이 아닐 수 있어요. 새로 받아 오지 못해서 마지막으로 받은 내용을 보여 드려요.
        </LiveNotice>
        <LivePostingBody :posting="posting" />
      </div>
    </LoadingSwap>

    <ScrapSavedToast />
  </div>
</template>
