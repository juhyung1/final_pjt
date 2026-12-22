<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import BaseViewToggle from '@/components/common/BaseViewToggle.vue'
import LivePostingPanel from '@/components/posting/LivePostingPanel.vue'
import PostingCalendar from '@/components/posting/PostingCalendar.vue'
import PostingCard from '@/components/posting/PostingCard.vue'
import PostingFilterPanel from '@/components/posting/PostingFilterPanel.vue'
import PostingResultHeader from '@/components/posting/PostingResultHeader.vue'
import ScrapSavedToast from '@/components/posting/ScrapSavedToast.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useIsDesktop } from '@/composables/useIsDesktop'
import { useScrollHold } from '@/composables/useScrollHold'
import ScrapPreviewCard from '@/features/posting/components/ScrapPreviewCard.vue'
import { useInterestRoleHint } from '@/features/posting/composables/useInterestRoleHint'
import { usePostingList } from '@/features/posting/composables/usePostingList'
import { conditionChips } from '@/features/posting/postingView'
import { cn } from '@/utils/cn'
import type { PostingSortValue } from '@/types/posting'

// S-19 공고 검색. 조건·쪽·불러오기는 usePostingList 가 맡고 이 파일은 화면을 조립한다.
// 등록 공고 탭은 "목록으로 보기"(필터 + 결과)와 "달력으로 보기"(마감 달력)를 전환한다.
// 목록 보기의 오른쪽 칸: 회원이면 "내 관심 공고"(ScrapPreviewCard) 아래에 필터 카드.
const list = usePostingList()
const { auth, isLive, isCalendar, filters, page, hasFilter, keywordInput, roles } = list
const { items, totalElements, totalPages, loading, loaded, error } = list
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), () => [
  isLive.value,
  isCalendar.value,
])

const KIND_OPTIONS = [
  { value: 'posted', label: '등록 공고' },
  { value: 'live', label: '실시간 공공기관' },
]
const kind = computed({
  get: () => (isLive.value ? 'live' : 'posted'),
  set: (value) => list.selectTab(value === 'live'),
})
const chips = computed(() => conditionChips(filters.value, roles.value))
// 모바일: 필터 카드는 접혀 있고 검색줄 옆 "필터 (N)" 버튼으로 연다(N = 검색어를 뺀 적용 조건 수). 데스크톱(lg)은 늘 펼쳐 둔다.
const isDesktop = useIsDesktop()
const isFilterOpen = ref(false)
const showFilters = computed(() => isDesktop.value || isFilterOpen.value)
// 쪽·조건이 바뀌어 목록 내용이 달라질 때만 바뀌는 키(150ms 로 사라졌다 나타난다). 같은 목록을 다시 불러온 경우에는 그대로다.
const listKey = computed(
  () => `${items.value[0]?.id ?? ''}:${items.value.length}:${items.value.at(-1)?.id ?? ''}`,
)
const filterCount = computed(() => chips.value.filter((chip) => chip.key !== 'keyword').length)
const onSort = (sort: PostingSortValue) => list.setQuery({ sort: sort === 'deadline' ? '' : sort })
const interestHint = useInterestRoleHint(
  computed(() => filters.value.sort),
  computed(() => auth.isLoggedIn),
)
</script>

<template>
  <div ref="screen" class="flex flex-col gap-6" :style="holdStyle">
    <BasePageHeader :title="isLive ? '실시간 공고' : '공고 검색'" />
    <LivePostingPanel v-if="isLive">
      <template #kind>
        <BaseToggleGroup
          v-model="kind"
          label="공고 종류"
          :options="KIND_OPTIONS"
          data-tour="posting-kind"
          class="min-[1100px]:hidden"
        />
      </template>
    </LivePostingPanel>

    <template v-else>
      <!-- 어떤 공고인지는 넓은 화면에서 왼쪽 사이드바가 맡아 여기서는 숨긴다 -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <BaseToggleGroup
          v-model="kind"
          label="공고 종류"
          :options="KIND_OPTIONS"
          data-tour="posting-kind"
          class="min-[1100px]:hidden"
        />
        <BaseViewToggle class="min-[1100px]:ml-auto" :is-calendar="isCalendar" @change="list.selectView" />
      </div>
      <div class="flex items-start gap-2" data-tour="posting-search">
        <div class="min-w-0 flex-1">
          <BaseSearchBar
            v-model="keywordInput"
            label="공고 검색어"
            recent-scope="posting"
            placeholder="검색어 (예: 백엔드)"
            @search="list.search"
          />
        </div>
        <BaseButton
          v-if="!isCalendar"
          class="lg:hidden"
          variant="secondary"
          aria-controls="posting-filter"
          :aria-expanded="isFilterOpen"
          @click="isFilterOpen = !isFilterOpen"
        >
          필터 ({{ filterCount }})
        </BaseButton>
      </div>

      <PostingCalendar
        v-if="isCalendar"
        :keyword="filters.keyword"
        @show-list="list.selectView(false)"
      />

      <!-- 필터는 오른쪽(12/22: 왼쪽은 메뉴 사이드바). 좁은 화면에서는 목록 위라서 순서는 그대로 두고 방향만 뒤집는다. -->
      <div v-else class="flex flex-col gap-6 lg:flex-row-reverse">
        <div class="flex shrink-0 flex-col gap-4 lg:w-64">
          <ScrapPreviewCard v-if="auth.isLoggedIn" />
          <BaseCollapse
            id="posting-filter"
            :open="showFilters"
            :class="cn(!showFilters && 'max-lg:-mb-6')"
          >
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
          </BaseCollapse>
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

            <Transition name="fade-fast" mode="out-in">
              <ul
                v-if="items.length"
                :key="listKey"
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
    <ScrapSavedToast />
  </div>
</template>
