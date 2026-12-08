<script setup lang="ts">
import { BOARD_TYPES, KEYWORD_MAX } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import LoadError from '@/components/record/LoadError.vue'
import PostListHead from '@/features/community/components/PostListHead.vue'
import PostListItem from '@/features/community/components/PostListItem.vue'
import { usePostList } from '@/features/community/composables/usePostList'
import { useAuthStore } from '@/stores/auth'
import { cn } from '@/utils/cn'
import { useRouter } from 'vue-router'

// S-23 게시판 목록 (공개). 조건·쪽·불러오기는 usePostList 가 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const auth = useAuthStore()
const list = usePostList()
const { filters, page, keywordInput, writeLink, loginLink, roles, items, loading, error } = list
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader
      eyebrow="커뮤니티"
      title="커뮤니티"
      description="실험 후기·멘토 Q&A·자유 글을 찾아요."
    >
      <BaseButton v-if="auth.isLoggedIn" @click="router.push(writeLink)">글쓰기</BaseButton>
      <RouterLink v-else class="self-center text-sm font-semibold text-primary-600" :to="loginLink">
        로그인하고 글쓰기
      </RouterLink>
    </BasePageHeader>

    <BaseToggleGroup
      :options="BOARD_TYPES"
      :model-value="filters.board"
      label="게시판"
      @update:model-value="list.selectBoard"
    />

    <div class="flex flex-wrap items-stretch gap-2.5">
      <div class="w-full flex-none sm:w-50">
        <BaseSelect
          :model-value="filters.jobRoleId"
          aria-label="직무"
          @update:model-value="list.setQuery({ jobRoleId: String($event) })"
        >
          <option value="">직무 전체</option>
          <option v-for="role in roles" :key="role.id" :value="String(role.id)">
            {{ role.name }}
          </option>
        </BaseSelect>
      </div>
      <div class="min-w-0 flex-1">
        <BaseSearchBar
          v-model="keywordInput"
          label="게시글 검색"
          placeholder="검색어"
          :maxlength="KEYWORD_MAX"
          @search="list.search"
        />
      </div>
    </div>

    <LoadingSwap :loading="loading && !list.loaded.value" class="flex flex-col gap-6">
      <template #skeleton><BaseSkeletonList :count="5" item-class="h-14" /></template>

      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
      </LoadError>

      <template v-else-if="list.loaded.value">
        <p class="sr-only" aria-live="polite">총 {{ list.totalElements.value }}건</p>

        <BaseEmpty
          v-if="items.length === 0"
          :title="list.hasFilter.value ? '조건에 맞는 글이 없어요' : '아직 글이 없어요'"
          message="다른 조건으로 찾아보거나 첫 글을 남겨 보세요."
        >
          <BaseButton
            v-if="list.hasFilter.value"
            variant="secondary"
            @click="router.push({ name: 'CommunityList', query: { board: filters.board } })"
          >
            조건 지우기
          </BaseButton>
          <BaseButton v-else-if="auth.isLoggedIn" @click="router.push(writeLink)"
            >첫 글 쓰기</BaseButton
          >
          <RouterLink v-else class="text-sm font-semibold text-primary-600" :to="loginLink">
            로그인하고 첫 글 쓰기
          </RouterLink>
        </BaseEmpty>

        <div
          v-else
          :class="
            cn(
              'overflow-hidden rounded-lg border border-line-card bg-surface transition-opacity duration-fast ease-out-soft',
              loading && 'opacity-60',
            )
          "
          :aria-busy="loading"
        >
          <PostListHead />
          <ul class="flex flex-col divide-y divide-line-card">
            <li v-for="post in items" :key="post.id" class="min-w-0">
              <PostListItem :post="post" />
            </li>
          </ul>
        </div>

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
