<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseStickyBar from '@/components/common/BaseStickyBar.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useIsDesktop } from '@/composables/useIsDesktop'
import { formatFetchedAt, useLivePostings } from '@/features/posting/composables/useLivePostings'
import { cn } from '@/utils/cn'
import LiveFilterPanel from './LiveFilterPanel.vue'
import LivePostingItem from './LivePostingItem.vue'

// S-19 실시간 공공기관 탭. 검색·필터·쪽·불러오기는 useLivePostings 가 맡고 이 파일은 화면을 조립한다.
// 12/21 QA: 등록 공고 목록 보기와 같은 짜임이다. 붙는 검색 줄 · 왼쪽 필터 카드(모바일은 "필터 (N)"로 연다) · 결과 머리 · 카드 목록.
const live = useLivePostings()
const { keyword, keywordInput, items, filtered, visible, fetchedAt, stale } = live
const { loading, loaded, error, currentPage, totalPages, filterCount } = live

const isDesktop = useIsDesktop()
const isFilterOpen = ref(false)
const showFilters = computed(() => isDesktop.value || isFilterOpen.value)
const hasFilter = computed(() => filterCount.value > 0)
</script>

<template>
  <div class="flex flex-col gap-6">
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

    <div class="flex flex-col gap-6 lg:flex-row">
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

      <div class="flex min-w-0 flex-1 flex-col gap-3.5">
        <p
          v-if="stale"
          class="rounded-row border border-notice-line bg-warning-50 px-4 py-3 text-sm text-warning-600"
          role="status"
        >
          최신이 아닐 수 있어요. 새로 받아 오지 못해서 마지막으로 받은 내용을 보여 드려요.
        </p>
        <p v-if="loaded && !error" class="font-heading text-title-sm text-ink" aria-live="polite">
          {{ filtered.length }}건
          <span v-if="fetchedAt" class="font-body text-xs text-ink-muted">
            · 기준 {{ formatFetchedAt(fetchedAt) }}
          </span>
        </p>

        <BaseSkeletonList v-if="loading && !loaded" item-class="h-28" />

        <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
          <BaseButton variant="secondary" @click="live.load">다시 시도</BaseButton>
        </LoadError>

        <template v-else>
          <BaseEmpty
            v-if="filtered.length === 0 && !loading"
            title="조건에 맞는 공고가 없어요"
            :message="
              items.length
                ? '고용 형태·지역·상시채용 조건을 바꾸거나 초기화해 보세요.'
                : '키워드를 바꾸거나 지우고 다시 찾아 보세요.'
            "
          >
            <BaseButton v-if="hasFilter" variant="secondary" @click="live.resetFilters">
              필터 초기화
            </BaseButton>
            <BaseButton v-else-if="keyword" variant="secondary" @click="live.clearKeyword">
              키워드 지우기
            </BaseButton>
          </BaseEmpty>

          <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

          <ul
            v-if="visible.length"
            :class="
              cn(
                'flex flex-col gap-3.5 transition-opacity duration-fast ease-out-soft',
                loading && 'opacity-60',
              )
            "
            :aria-busy="loading"
          >
            <li v-for="item in visible" :key="item.id"><LivePostingItem :item="item" /></li>
          </ul>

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
