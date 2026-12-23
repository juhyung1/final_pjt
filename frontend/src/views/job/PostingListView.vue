<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseViewToggle from '@/components/common/BaseViewToggle.vue'
import LivePostingPanel from '@/components/posting/LivePostingPanel.vue'
import PostingCalendar from '@/components/posting/PostingCalendar.vue'
import PostingCard from '@/components/posting/PostingCard.vue'
import PostingFilterPanel from '@/components/posting/PostingFilterPanel.vue'
import PostingResultHeader from '@/components/posting/PostingResultHeader.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import ScrapPreviewCard from '@/features/posting/components/ScrapPreviewCard.vue'
import { useInterestRoleHint } from '@/features/posting/composables/useInterestRoleHint'
import { usePostingList } from '@/features/posting/composables/usePostingList'
import { conditionChips } from '@/features/posting/postingView'
import { cn } from '@/utils/cn'
import type { PostingSortValue } from '@/types/posting'

// S-19 공고 검색. 조건·쪽·불러오기는 usePostingList 가 맡고 이 파일은 화면을 조립한다.
// 등록 공고 탭은 "목록"(결과)과 "달력"(마감 달력)를 전환한다.
// 필터는 검색창의 깔때기 버튼으로 연다. 목록 보기의 오른쪽 칸은 회원의 "내 관심 공고"(ScrapPreviewCard)만 둔다.
const list = usePostingList()
const { auth, isLive, isCalendar, filters, page, hasFilter, keywordInput, roles } = list
const { items, totalElements, totalPages, loading, loaded, error } = list
const calendar = useTemplateRef<InstanceType<typeof PostingCalendar>>('calendar')
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), () => [
  isLive.value,
  isCalendar.value,
])

const chips = computed(() => conditionChips(filters.value, roles.value))
// 쪽·조건이 바뀌어 목록 내용이 달라질 때만 바뀌는 키(150ms 로 사라졌다 나타난다). 같은 목록을 다시 불러온 경우에는 그대로다.
const listKey = computed(
  () => `${items.value[0]?.id ?? ''}:${items.value.length}:${items.value.at(-1)?.id ?? ''}`,
)
// 검색창 깔때기 버튼에 적는 수: 검색어를 뺀 적용 조건 수
const filterCount = computed(() => chips.value.filter((chip) => chip.key !== 'keyword').length)
const onSort = (sort: PostingSortValue) => list.setQuery({ sort: sort === 'deadline' ? '' : sort })
const interestHint = useInterestRoleHint(
  computed(() => filters.value.sort),
  computed(() => auth.isLoggedIn),
)
</script>

<template>
  <div ref="screen" class="flex flex-col gap-6" :style="holdStyle">
    <BasePageHeader :title="isLive ? '실시간 공고' : '등록 공고'" />
    <LivePostingPanel v-if="isLive" />

    <template v-else>
      <div class="flex flex-wrap items-center gap-3" data-tour="posting-search">
        <div class="min-w-0 flex-1">
          <BaseSearchBar
            v-model="keywordInput"
            label="공고 검색어"
            recent-scope="posting"
            placeholder="검색어 (예: 백엔드)"
            @search="list.search"
            :filter-count="isCalendar ? undefined : filterCount"
            @reset="list.resetAll(() => calendar?.reload())"
          >
            <template #filter="{ close }">
              <PostingFilterPanel
                :filters="filters"
                :roles="roles"
                :is-logged-in="auth.isLoggedIn"
                :login-link="list.loginLink.value"
                @change="list.setQuery"
                @reset="list.resetFilters"
                @close="close"
              />
            </template>
          </BaseSearchBar>
        </div>
        <BaseViewToggle class="ml-auto" :is-calendar="isCalendar" @change="list.selectView" />
      </div>

      <PostingCalendar
        v-if="isCalendar"
        ref="calendar"
        :keyword="filters.keyword"
        @show-list="list.selectView(false)"
      />

      <!-- 관심 공고는 오른쪽(12/22: 왼쪽은 메뉴 사이드바). 좁은 화면에서는 목록 위라서 순서는 그대로 두고 방향만 뒤집는다. -->
      <div v-else class="flex flex-col gap-6 lg:flex-row-reverse">
        <!-- 넓은 화면에서는 왼쪽 메뉴처럼 스크롤을 따라 상단바 아래에 머문다(sticky) -->
        <div v-if="auth.isLoggedIn" class="shrink-0 lg:w-64">
          <ScrapPreviewCard class="lg:sticky lg:top-[calc(var(--header-height)+--spacing(9))]" />
        </div>

        <div class="flex min-w-0 flex-1 flex-col gap-3.5">
          <PostingResultHeader
            :total="loaded && !error ? totalElements : null"
            :chips="chips"
            :sort="filters.sort"
            :is-logged-in="auth.isLoggedIn"
            @sort="onSort"
            @remove-chip="list.removeChip"
            @clear-chips="list.clearChips"
          />
          <p v-if="interestHint" class="text-sm text-text-muted">
            관심 직무를 고르면 그 직무 공고를 먼저 보여 드려요
            <RouterLink
              :to="{ name: 'MyPage', query: { tab: 'roles' } }"
              class="text-primary-600 underline"
              >관심 직무 고르기</RouterLink
            >
          </p>

          <BaseSkeletonList
            v-if="loading && !loaded"
            :count="5"
            item-class="h-41 md:h-34"
            gap-class="gap-2"
          />

          <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
            <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
          </LoadError>

          <template v-else>
            <BaseEmpty
              v-if="items.length === 0 && !loading && !hasFilter"
              message="등록된 공고가 아직 없어요."
            >
              <BaseButton variant="secondary" to="/jobs">직무 둘러보기</BaseButton>
            </BaseEmpty>
            <BaseEmpty
              v-else-if="items.length === 0 && !loading"
              title="조건에 맞는 공고가 없어요"
              message="검색어와 필터는 그대로 두었어요. 조건을 바꾸거나 초기화해 보세요."
            >
              <BaseButton variant="secondary" @click="list.resetFilters">필터 초기화</BaseButton>
            </BaseEmpty>

            <BaseSkeletonList
              v-if="loading && !items.length"
              :count="5"
              item-class="h-41 md:h-34"
              gap-class="gap-2"
            />

            <Transition name="fade-fast" mode="out-in">
              <ul
                v-if="items.length"
                :key="listKey"
                :class="
                  cn(
                    'flex flex-col gap-2 transition-opacity duration-fast ease-out-soft',
                    loading && 'opacity-60',
                  )
                "
                :aria-busy="loading"
              >
                <li v-for="item in items" :key="item.id">
                  <PostingCard :posting="item" :show-match="filters.sort === 'recommended'" />
                </li>
              </ul>
            </Transition>

            <BasePager
              v-if="totalPages > 1"
              :page="page"
              :total-pages="totalPages"
              :block-size="5"
              @change="list.goToPage"
            />
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
