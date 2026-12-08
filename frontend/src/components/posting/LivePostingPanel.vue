<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import { formatFetchedAt, useLivePostings } from '@/features/posting/composables/useLivePostings'
import { cn } from '@/utils/cn'
import LivePostingItem from './LivePostingItem.vue'
import LiveSearchPanel from './LiveSearchPanel.vue'

// S-19 실시간 공공기관 탭. 검색·쪽·불러오기는 useLivePostings 가 맡고 이 파일은 화면을 조립한다.
const live = useLivePostings()
const {
  keyword,
  keywordInput,
  items,
  visible,
  fetchedAt,
  stale,
  loading,
  loaded,
  error,
  currentPage,
  totalPages,
} = live
</script>

<template>
  <div class="flex flex-col gap-4">
    <LiveSearchPanel
      v-model="keywordInput"
      :active-keyword="keyword"
      @search="live.search"
      @pick="live.pickKeyword"
    />

    <p
      v-if="stale"
      class="rounded-row border border-notice-line bg-warning-50 px-4 py-3 text-sm text-warning-600"
      role="status"
    >
      최신이 아닐 수 있어요. 새로 받아 오지 못해서 마지막으로 받은 내용을 보여 드려요.
    </p>
    <p v-if="loaded && !error" class="font-heading text-title-sm text-ink" aria-live="polite">
      {{ items.length }}건
      <span v-if="fetchedAt" class="font-body text-xs text-ink-muted">
        · 기준 {{ formatFetchedAt(fetchedAt) }}
      </span>
    </p>

    <div v-if="loading && !loaded" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="live.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="live.load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="items.length === 0 && !loading"
        title="조건에 맞는 공고가 없어요"
        message="키워드를 바꾸거나 지우고 다시 찾아 보세요."
      >
        <BaseButton v-if="keyword" variant="secondary" @click="live.clearKeyword">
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
      >
        <li v-for="item in visible" :key="item.id"><LivePostingItem :item="item" /></li>
      </ul>

      <BasePager
        v-if="totalPages > 1"
        :page="currentPage"
        :total-pages="totalPages"
        @change="live.goToPage"
      />
    </template>
  </div>
</template>
