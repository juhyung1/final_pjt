<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import LivePostingPanel from '@/components/posting/LivePostingPanel.vue'
import PostingCalendar from '@/components/posting/PostingCalendar.vue'
import PostingCard from '@/components/posting/PostingCard.vue'
import PostingFilterPanel from '@/components/posting/PostingFilterPanel.vue'
import PostingResultHeader from '@/components/posting/PostingResultHeader.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useInterestRoleHint } from '@/features/posting/composables/useInterestRoleHint'
import { usePostingList } from '@/features/posting/composables/usePostingList'
import { conditionChips } from '@/features/posting/postingView'
import { cn } from '@/utils/cn'
import type { PostingSortValue } from '@/types/posting'

// S-19 공고 검색. 조건·쪽·불러오기는 usePostingList 가 맡고 이 파일은 화면을 조립한다.
// 등록 공고 탭은 "목록으로 보기"(필터 + 결과)와 "달력으로 보기"(마감 달력)를 전환한다.
const list = usePostingList()
const { auth, isLive, isCalendar, filters, page, hasFilter, keywordInput, roles } = list
const { items, totalElements, totalPages, loading, loaded, error } = list

const KIND_OPTIONS = [
  { value: 'posted', label: '등록 공고' },
  { value: 'live', label: '실시간 공공기관' },
]
const VIEW_OPTIONS = [
  { value: 'list', label: '목록으로 보기' },
  { value: 'calendar', label: '달력으로 보기' },
]
const kind = computed({
  get: () => (isLive.value ? 'live' : 'posted'),
  set: (value) => list.selectTab(value === 'live'),
})
const chips = computed(() => conditionChips(filters.value, roles.value))
const onSort = (sort: PostingSortValue) => list.setQuery({ sort: sort === 'deadline' ? '' : sort })
const interestHint = useInterestRoleHint(
  computed(() => filters.value.sort),
  computed(() => auth.isLoggedIn),
)
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader
      eyebrow="채용 공고"
      title="공고 검색"
      description="등록 공고와 공공기관 실시간 공고를 찾아요."
    />
    <BaseToggleGroup v-model="kind" label="공고 종류" :options="KIND_OPTIONS" />

    <LivePostingPanel v-if="isLive" />

    <template v-else>
      <BaseSegmentedControl
        label="보기 방식"
        :options="VIEW_OPTIONS"
        :model-value="isCalendar ? 'calendar' : 'list'"
        @select="list.selectView($event === 'calendar')"
      />
      <BaseSearchBar
        v-model="keywordInput"
        label="공고 검색어"
        placeholder="검색어 (예: 백엔드 신입)"
        @search="list.search"
      />

      <PostingCalendar
        v-if="isCalendar"
        :keyword="filters.keyword"
        @show-list="list.selectView(false)"
      />

      <div v-else class="flex flex-col gap-6 lg:flex-row">
        <PostingFilterPanel
          :filters="filters"
          :roles="roles"
          :is-logged-in="auth.isLoggedIn"
          :login-link="list.loginLink.value"
          @change="list.setQuery"
          @select-skill="list.selectSkill"
          @remove-skill="list.removeSkillChip"
          @reset="list.resetFilters"
        />

        <div class="flex min-w-0 flex-1 flex-col gap-3.5">
          <PostingResultHeader
            :total="loaded && !error ? totalElements : null"
            :chips="chips"
            :sort="filters.sort"
            :is-logged-in="auth.isLoggedIn"
            @sort="onSort"
            @clear-competency="list.clearCompetency"
          />
          <p v-if="interestHint" class="text-sm text-text-muted">
            관심 직무를 고르면 그 직무 공고를 먼저 보여 드려요
            <RouterLink :to="{ name: 'MyPage' }" class="text-primary-600 underline"
              >관심 직무 고르기</RouterLink
            >
          </p>

          <BaseSkeletonList v-if="loading && !loaded" item-class="h-28" />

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

            <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

            <ul
              v-if="items.length"
              :class="
                cn(
                  'flex flex-col gap-3.5 transition-opacity duration-fast ease-out-soft',
                  loading && 'opacity-60',
                )
              "
              :aria-busy="loading"
            >
              <li v-for="item in items" :key="item.id">
                <PostingCard :posting="item" :show-match="filters.sort === 'recommended'" />
              </li>
            </ul>

            <BasePager
              v-if="totalPages > 1"
              :page="page"
              :total-pages="totalPages"
              @change="list.goToPage"
            />
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
