<script setup lang="ts">
import { BOARD_TYPES, KEYWORD_MAX, NO_ROLE_LABEL, NO_ROLE_QUERY } from '@/api/posts'
import BaseAppliedFilters from '@/components/common/BaseAppliedFilters.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseStickyBar from '@/components/common/BaseStickyBar.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import LoadError from '@/components/record/LoadError.vue'
import { communityEmptyCopy } from '@/features/community/communityEmpty'
import CommunitySidebar from '@/features/community/components/CommunitySidebar.vue'
import PostListTable from '@/features/community/components/PostListTable.vue'
import { usePostList } from '@/features/community/composables/usePostList'
import { postListChips } from '@/features/community/postListChips'
import { useAuthStore } from '@/stores/auth'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

// S-23 게시판 목록 (공개). 조건·쪽·불러오기는 usePostList 가 맡고 이 파일은 화면을 조립한다.
// 넓은 화면은 목록 오른쪽에 사이드바(인기글·내 활동, 12/21 QA), 좁은 화면은 목록 아래에 둔다.
const router = useRouter()
const auth = useAuthStore()
const list = usePostList()
const emptyCopy = computed(() => communityEmptyCopy(list.hasFilter.value))
const { filters, page, keywordInput, writeLink, loginLink, roles, items, loading, error } = list

// 적용한 조건 칩(직무·검색어). × 는 그 조건만, "전체 해제"는 둘 다 지운다(게시판은 조건이 아니라 그대로 둔다).
const appliedChips = computed(() => postListChips(filters.value, roles.value))
// 쪽·조건이 바뀌어 목록 내용이 달라질 때만 바뀌는 키(150ms 로 사라졌다 나타난다). 같은 목록을 다시 불러온 경우에는 그대로다.
const listKey = computed(
  () => `${items.value[0]?.id ?? ''}:${items.value.length}:${items.value.at(-1)?.id ?? ''}`,
)
const removeApplied = (key: string) => list.setQuery({ [key]: '' })
const clearApplied = () => list.setQuery({ jobRoleId: '', keyword: '' })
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

    <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div class="flex min-w-0 flex-1 flex-col gap-6">
        <BaseToggleGroup
          :options="BOARD_TYPES"
          :model-value="filters.board"
          label="게시판"
          @update:model-value="list.selectBoard"
        />

        <BaseStickyBar>
          <div class="flex flex-wrap items-stretch gap-2.5">
            <div class="w-full flex-none sm:w-50">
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
            <div class="min-w-0 flex-1">
              <BaseSearchBar
                v-model="keywordInput"
                label="게시글 검색"
                recent-scope="community"
                placeholder="검색어"
                :maxlength="KEYWORD_MAX"
                @search="list.search"
              />
            </div>
          </div>
        </BaseStickyBar>
        <BaseAppliedFilters :chips="appliedChips" @remove="removeApplied" @clear="clearApplied" />

        <LoadingSwap :loading="loading && !list.loaded.value" class="flex flex-col gap-6">
          <template #skeleton><BaseSkeletonList :count="5" item-class="h-14" /></template>

          <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
            <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
          </LoadError>

          <template v-else-if="list.loaded.value">
            <p class="sr-only" aria-live="polite">총 {{ list.totalElements.value }}건</p>

            <Transition name="fade-fast" mode="out-in">
              <BaseEmpty
                v-if="items.length === 0"
                key="empty"
                :title="emptyCopy.title"
                :message="emptyCopy.message"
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

              <PostListTable v-else :key="listKey" :items="items" :busy="loading" />
            </Transition>

            <BasePager
              v-if="list.totalPages.value > 1"
              :page="page"
              :total-pages="list.totalPages.value"
              @change="list.goToPage"
            />
          </template>
        </LoadingSwap>
      </div>
      <CommunitySidebar class="lg:w-75 lg:shrink-0" />
    </div>
  </div>
</template>
