<script setup lang="ts">
import { BOARD_TYPES, KEYWORD_MAX, NO_ROLE_LABEL, NO_ROLE_QUERY } from '@/api/posts'
import BaseAppliedFilters from '@/components/common/BaseAppliedFilters.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import LoadError from '@/components/record/LoadError.vue'
import { communityEmptyCopy } from '@/features/community/communityEmpty'
import CommunitySidebar from '@/features/community/components/CommunitySidebar.vue'
import PostListTable from '@/features/community/components/PostListTable.vue'
import PostSortBar from '@/features/community/components/PostSortBar.vue'
import { usePostList } from '@/features/community/composables/usePostList'
import { SEARCH_INS } from '@/features/community/postSearchScope'
import { postListChips } from '@/features/community/postListChips'
import { boardTitleOf } from '@/components/layout/navMenus'
import { useAuthStore } from '@/stores/auth'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

// S-23 게시판 목록 (공개). 조건·쪽·불러오기는 usePostList 가 맡고 이 파일은 화면을 조립한다.
// 넓은 화면은 목록 오른쪽에 사이드바(인기글·내 활동, 12/21 QA), 좁은 화면은 목록 아래에 둔다.
const router = useRouter()
const route = useRoute()
// 제목은 메뉴에서 누른 게시판 이름과 같다(메뉴 목록이 이름의 기준이다).
const boardTitle = computed(() => boardTitleOf(route.fullPath))
const auth = useAuthStore()
const list = usePostList()
const emptyCopy = computed(() => communityEmptyCopy(list.hasFilter.value))
const { filters, page, keywordInput, writeLink, loginLink, roles, items, loading, error } = list

// 적용한 조건 칩(직무·검색어). × 는 그 조건만, "전체 해제"·"조건 지우기"는 둘 다 지운다(게시판·정렬은 조건이 아니라 그대로 둔다).
const appliedChips = computed(() => postListChips(filters.value, roles.value))
// 쪽·조건·정렬이 바뀌어 목록 내용이나 순서가 달라질 때만 바뀌는 키(150ms 로 사라졌다 나타난다). 같은 목록을 다시 불러온 경우에는 그대로다.
// 정렬은 고정 글·끝 글이 그대로인 채 가운데 순서만 바꿀 수 있어 id 를 모두 잇는다.
const listKey = computed(() => items.value.map((post) => post.id).join(','))
const removeApplied = (key: string) => list.setQuery({ [key]: '' })
const clearApplied = () => list.setQuery({ jobRoleId: '', keyword: '' })
</script>

<template>
  <!-- 1100px 부터 글쓰기 버튼은 검색·필터 줄의 오른쪽 끝에 놓는다. 그 아래 폭은 제목 줄 · 본문 · 사이드 순서 그대로다. -->
  <!-- lg(rem)와 min-[1100px](px)는 CSS 순서가 폭 순서와 달라, 서로 덮는 값은 lg:max-[1100px] 로 범위를 나눈다. -->
  <div
    class="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-start lg:gap-x-0 lg:max-[1100px]:grid-rows-[auto_auto_1fr] min-[1100px]:grid-rows-[auto_1fr]"
  >
    <BasePageHeader
      :title="boardTitle"
      class="lg:max-[1100px]:col-span-3 min-[1100px]:col-start-2 min-[1100px]:row-start-1 min-[1100px]:pl-2.5"
    >
      <BaseButton variant="create" v-if="auth.isLoggedIn" @click="router.push(writeLink)"
        >글쓰기</BaseButton
      >
      <RouterLink v-else class="self-center text-sm font-semibold text-primary-600" :to="loginLink">
        로그인하고 글쓰기
      </RouterLink>
    </BasePageHeader>

    <div
      class="flex min-w-0 flex-col gap-6 lg:max-[1100px]:col-span-2 lg:max-[1100px]:row-start-2 min-[1100px]:col-start-1 min-[1100px]:row-start-1"
    >
      <BaseToggleGroup
        :options="BOARD_TYPES"
        :model-value="filters.board"
        label="게시판"
        class="min-[1100px]:hidden"
        @update:model-value="list.selectBoard"
      />

      <div class="flex flex-wrap items-stretch gap-2.5">
        <div class="min-w-0 flex-1 sm:flex-none sm:max-[1100px]:w-50 min-[1100px]:w-40">
          <BaseSelect
            :model-value="filters.jobRoleId"
            aria-label="직무"
            @update:model-value="list.setQuery({ jobRoleId: String($event) })"
          >
            <option value="">직무 전체</option>
            <option :value="NO_ROLE_QUERY">{{ NO_ROLE_LABEL }}</option>
            <option v-for="role in roles" :key="role.id" :value="String(role.id)">
              {{ role.name }}
            </option>
          </BaseSelect>
        </div>
        <div class="w-32 flex-none">
          <BaseSelect
            :model-value="filters.searchIn"
            aria-label="검색 범위"
            @update:model-value="list.selectSearchIn(String($event))"
          >
            <option v-for="scope in SEARCH_INS" :key="scope.value" :value="scope.value">
              {{ scope.label }}
            </option>
          </BaseSelect>
        </div>
        <div class="w-full min-w-0 sm:w-auto sm:flex-1">
          <BaseSearchBar
            v-model="keywordInput"
            label="게시글 검색"
            recent-scope="community"
            placeholder="검색어"
            :maxlength="KEYWORD_MAX"
            @search="list.search"
            @reset="list.resetAll"
          />
        </div>
      </div>
    </div>

    <div
      class="flex min-w-0 flex-col gap-6 lg:col-span-2 lg:col-start-1 lg:max-[1100px]:row-start-3 min-[1100px]:row-start-2"
    >
      <BaseAppliedFilters :chips="appliedChips" @remove="removeApplied" @clear="clearApplied" />

      <LoadingSwap :loading="loading && !list.loaded.value" class="flex flex-col gap-6">
        <template #skeleton>
          <BaseSkeletonArea class="flex flex-col gap-3">
            <BaseSkeleton size-class="h-9 w-52 self-end" />
            <BaseSkeleton shape="block" size-class="h-130 sm:h-95" />
          </BaseSkeletonArea>
        </template>

        <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
          <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
        </LoadError>

        <template v-else-if="list.loaded.value">
          <p class="sr-only" aria-live="polite">총 {{ list.totalElements.value }}건</p>

          <div class="flex flex-col gap-3">
            <PostSortBar v-if="items.length > 0" :sort="list.sort.value" @sort="list.selectSort" />
            <Transition name="fade-fast" mode="out-in">
              <BaseEmpty
                v-if="items.length === 0"
                key="empty"
                :title="emptyCopy.title"
                :message="emptyCopy.message"
              >
                <BaseButton v-if="list.hasFilter.value" variant="secondary" @click="clearApplied">
                  조건 지우기
                </BaseButton>
                <BaseButton
                  v-else-if="auth.isLoggedIn"
                  variant="create"
                  @click="router.push(writeLink)"
                  >첫 글 쓰기</BaseButton
                >
                <RouterLink v-else class="text-sm font-semibold text-primary-600" :to="loginLink">
                  로그인하고 첫 글 쓰기
                </RouterLink>
              </BaseEmpty>

              <PostListTable v-else :key="listKey" :items="items" :busy="loading" />
            </Transition>
          </div>

          <BasePager
            v-if="items.length > 0"
            :page="page"
            :total-pages="list.totalPages.value"
            @change="list.goToPage"
          />
        </template>
      </LoadingSwap>
    </div>
    <CommunitySidebar
      class="lg:col-start-3 lg:row-span-2 lg:ml-6 lg:w-64 lg:max-[1100px]:row-start-2 min-[1100px]:row-start-1"
    />
  </div>
</template>
