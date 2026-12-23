<script setup lang="ts">
import { toRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import type { Post } from '@/types/community'
import { usePostEngagement } from '../composables/usePostEngagement'
import PostEngagementButton from './PostEngagementButton.vue'
import PostReportModal from './PostReportModal.vue'

// S-24 글 아래 좋아요·스크랩·신고 줄 (WT-07). 상태는 usePostEngagement, 신고 입력은 PostReportModal 이 맡는다.
// 결과는 버튼 색과 숫자로만 보이고 토스트는 띄우지 않는다(12/23 사용자 결정). 실패하면 버튼 아래에 이유를 적는다.
// 비회원이 누르면 요청 없이 로그인 안내가 나온다. 내 글에는 신고 버튼이 없다(서버도 403).
interface Props {
  post: Post
}

const props = defineProps<Props>()
const e = usePostEngagement(toRef(props, 'post'))
</script>

<template>
  <section class="flex flex-col gap-2" aria-label="글 반응">
    <div class="flex flex-wrap items-center gap-2">
      <PostEngagementButton
        kind="like"
        :count="e.likeCount.value"
        :pressed="e.liked.value"
        :pending="e.likePending.value"
        @click="e.onLike"
      />
      <PostEngagementButton
        kind="scrap"
        :count="e.scrapCount.value"
        :pressed="e.scrapped.value"
        :pending="e.scrapPending.value"
        @click="e.onScrap"
      />
      <BaseButton
        v-if="!post.mine && !e.reportDone.value"
        class="ml-auto"
        variant="ghost"
        size="sm"
        @click="e.openReport"
      >
        신고
      </BaseButton>
      <span v-else-if="e.reportDone.value" class="ml-auto text-label text-text-muted" role="status">
        신고가 접수됐어요.
      </span>
    </div>
    <p v-if="e.needLogin.value" class="text-label text-text-muted" role="status">
      로그인하면 좋아요·스크랩·신고를 할 수 있어요.
      <RouterLink class="font-semibold text-primary-600" :to="e.loginLink.value">로그인</RouterLink>
    </p>
    <p v-if="e.actionError.value" class="text-label text-danger-600" role="alert">
      {{ e.actionError.value }}
    </p>
    <PostReportModal
      v-model="e.reportOpen.value"
      :loading="e.reporting.value"
      :error="e.reportError.value"
      @submit="e.onReport"
    />
  </section>
</template>
