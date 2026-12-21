<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LoadError from '@/components/record/LoadError.vue'
import { ACTIVITY_EMPTY, ACTIVITY_TYPES } from '@/features/community/communityActivity'
import PostListTable from '@/features/community/components/PostListTable.vue'
import { useMyPostList } from '@/features/community/composables/useMyPostList'

// 커뮤니티 내 활동 (12/21 QA, 회원). 사이드바 "내 활동"에서 들어온다.
// 종류(쓴 글·좋아요·댓글·스크랩)는 탭, 쪽은 아래 쪽 번호. 모든 게시판의 글이 최신 글순으로 나온다.
// 상태는 useMyPostList 가 맡고 이 파일은 화면을 조립한다(게시판 목록과 같은 줄 모양).
const list = useMyPostList()
const { type, page, items, loading, error } = list
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader
      eyebrow="커뮤니티"
      title="내 활동"
      description="내가 쓴 글과 좋아요·댓글·스크랩한 글을 모아 봐요."
    >
      <RouterLink
        class="self-center text-sm font-semibold text-primary-600"
        :to="{ name: 'CommunityList' }"
      >
        커뮤니티로 돌아가기
      </RouterLink>
    </BasePageHeader>

    <BaseToggleGroup
      :options="ACTIVITY_TYPES"
      :model-value="type"
      label="내 활동 종류"
      @update:model-value="list.selectType"
    />

    <LoadingSwap :loading="loading && !list.loaded.value" class="flex flex-col gap-6">
      <template #skeleton><BaseSkeletonList :count="5" item-class="h-14" /></template>

      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
      </LoadError>

      <template v-else-if="list.loaded.value">
        <p class="sr-only" aria-live="polite">총 {{ list.totalElements.value }}건</p>

        <BaseEmpty
          v-if="items.length === 0"
          :title="ACTIVITY_EMPTY[type]"
          message="커뮤니티에서 다른 사람의 글을 둘러보세요."
        >
          <BaseButton variant="secondary" :to="{ name: 'CommunityList' }">커뮤니티 보기</BaseButton>
        </BaseEmpty>

        <PostListTable v-else :items="items" :busy="loading" />

        <BasePager
          v-if="list.totalPages.value > 1"
          :page="page"
          :total-pages="list.totalPages.value"
          @change="list.goToPage"
        />
      </template>
    </LoadingSwap>
  </div>
</template>
