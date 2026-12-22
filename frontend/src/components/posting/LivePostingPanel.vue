<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseStickyBar from '@/components/common/BaseStickyBar.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useIsDesktop } from '@/composables/useIsDesktop'
import ScrapPreviewCard from '@/features/posting/components/ScrapPreviewCard.vue'
import { formatFetchedAt, useLivePostings } from '@/features/posting/composables/useLivePostings'
import { LIVE_SORT_OPTIONS, LIVE_VIEW_OPTIONS } from '@/features/posting/liveFilter'
import { useAuthStore } from '@/stores/auth'
import type { LiveSort } from '@/types/posting'
import { cn } from '@/utils/cn'
import LiveFilterPanel from './LiveFilterPanel.vue'
import LiveNotice from './LiveNotice.vue'
import LivePostingCalendar from './LivePostingCalendar.vue'
import LivePostingList from './LivePostingList.vue'
import PostingResultHeader from './PostingResultHeader.vue'

// S-19 실시간 공공기관 탭. 검색·필터·정렬·쪽·불러오기는 useLivePostings 가 맡고 이 파일은 화면을 조립한다. 등록 공고 탭과 같은
// 짜임(보기 전환·검색 줄·내 관심 공고와 필터·결과·마감 달력)이고, 공공데이터에 값이 없는 추천순·직무·기술 필터는 두지 않는다.
const auth = useAuthStore()
const live = useLivePostings()
const { keyword, keywordInput, items, filtered, visible, fetchedAt, stale } = live
const { loading, loaded, error, currentPage, totalPages, filterCount, chips, sort, isCalendar } =
  live

const isDesktop = useIsDesktop()
const isFilterOpen = ref(false)
const showFilters = computed(() => isDesktop.value || isFilterOpen.value)
const hasFilter = computed(() => filterCount.value > 0)
</script>

<template>
  <div class="flex flex-col gap-6">
    <BaseSegmentedControl
      label="보기 방식"
      :options="LIVE_VIEW_OPTIONS"
      :model-value="isCalendar ? 'calendar' : 'list'"
      @select="live.selectView($event === 'calendar')"
    />
    <BaseStickyBar>
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <BaseSearchBar
            v-model="keywordInput"
            label="실시간 공고 키워드"
            recent-scope="live-posting"
            placeholder="검색어 (예: 데이터)"
            @search="live.search"
          />
        </div>
        <BaseButton
          v-if="!isCalendar"
          class="lg:hidden"
          variant="secondary"
          aria-controls="live-filter"
          :aria-expanded="isFilterOpen"
          @click="isFilterOpen = !isFilterOpen"
        >
          필터 ({{ filterCount }})
        </BaseButton>
      </div>
    </BaseStickyBar>

    <LiveNotice v-if="stale">
      최신이 아닐 수 있어요. 새로 받아 오지 못해서 마지막으로 받은 내용을 보여 드려요.
    </LiveNotice>

    <template v-if="isCalendar">
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="live.load">다시 시도</BaseButton>
      </LoadError>
      <LivePostingCalendar
        v-else
        :items="items"
        :loading="loading"
        @show-list="live.selectView(false)"
      />
    </template>

    <div v-else class="flex flex-col gap-6 lg:flex-row">
      <div class="flex shrink-0 flex-col gap-4 lg:w-75">
        <ScrapPreviewCard v-if="auth.isLoggedIn" />
        <BaseCollapse
          id="live-filter"
          :open="showFilters"
          :class="cn('shrink-0 lg:w-75', !showFilters && 'max-lg:-mb-6')"
        >
          <LiveFilterPanel
            :active-keyword="keyword"
            :hire-types="live.hireTypes.value"
            :regions="live.regions.value"
            :always-open="live.alwaysOpen.value"
            :hire-options="live.hireOptions.value"
            :region-options="live.regionOptions.value"
            @pick="live.pickKeyword"
            @toggle="live.toggleFilter"
            @toggle-always="live.toggleAlwaysOpen"
            @reset="live.resetFilters"
          />
        </BaseCollapse>
      </div>

      <div class="flex min-w-0 flex-1 flex-col gap-3.5">
        <PostingResultHeader
          :total="loaded && !error ? filtered.length : null"
          :chips="chips"
          :sort="sort"
          :is-logged-in="false"
          :sort-options="LIVE_SORT_OPTIONS"
          @sort="live.setSort($event as LiveSort)"
          @remove-chip="live.removeChip"
          @clear-chips="live.resetFilters"
        />
        <p v-if="loaded && !error && fetchedAt" class="text-xs text-ink-muted">
          기준 {{ formatFetchedAt(fetchedAt) }}
        </p>

        <BaseSkeletonList v-if="loading && !loaded" item-class="h-28" />

        <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
          <BaseButton variant="secondary" @click="live.load">다시 시도</BaseButton>
        </LoadError>

        <template v-else>
          <LivePostingList
            :items="visible"
            :total="filtered.length"
            :has-received="items.length > 0"
            :has-filter="hasFilter"
            :keyword="keyword"
            :loading="loading"
            @reset="live.resetFilters"
            @clear-keyword="live.clearKeyword"
          />

          <BasePager
            v-if="totalPages > 1"
            :page="currentPage"
            :total-pages="totalPages"
            :block-size="5"
            @change="live.goToPage"
          />
        </template>
      </div>
    </div>
  </div>
</template>
