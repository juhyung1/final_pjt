<script setup lang="ts">
import { toRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import type { Post } from '@/types/community'
import { usePostEngagement } from '../composables/usePostEngagement'
import PostReportModal from './PostReportModal.vue'

// S-24 글 아래 좋아요·스크랩·신고 줄 (WT-07). 상태는 usePostEngagement, 신고 입력은 PostReportModal 이 맡는다.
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
      <BaseButton
        :variant="e.liked.value ? 'primary' : 'secondary'"
        size="sm"
        :aria-pressed="e.liked.value"
        :loading="e.likePending.value"
        @click="e.onLike"
      >
        <span class="inline-flex items-center gap-1.5">
          <BaseIcon :name="e.liked.value ? 'heart-fill' : 'heart'" class="size-4" />
          좋아요 {{ e.likeCount.value }}
        </span>
      </BaseButton>
      <BaseButton
        :variant="e.scrapped.value ? 'primary' : 'secondary'"
        size="sm"
        :aria-pressed="e.scrapped.value"
        :loading="e.scrapPending.value"
        @click="e.onScrap"
      >
        <span class="inline-flex items-center gap-1.5">
          <BaseIcon :name="e.scrapped.value ? 'star' : 'star-outline'" class="size-4" />
          {{ e.scrapped.value ? '스크랩됨' : '스크랩' }}
        </span>
      </BaseButton>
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
