<script setup lang="ts">
import { LIVE_KEYWORDS } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import { formatFetchedAt, useLivePostings } from '@/features/posting/composables/useLivePostings'
import { cn } from '@/utils/cn'
import LivePostingItem from './LivePostingItem.vue'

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
    <BaseCard
      as="form"
      role="search"
      aria-label="실시간 공공기관 공고 검색"
      @submit.prevent="live.search"
    >
      <div class="flex items-end gap-2">
        <div class="min-w-0 flex-1">
          <BaseInput
            v-model="keywordInput"
            label="키워드"
            type="search"
            placeholder="제목이나 기관 이름"
          />
        </div>
        <BaseButton type="submit">검색</BaseButton>
      </div>
      <div class="flex flex-wrap items-center gap-2" role="group" aria-label="추천 키워드">
        <span class="text-body-sm text-ink-soft">추천 키워드</span>
        <button
          v-for="word in LIVE_KEYWORDS"
          :key="word"
          type="button"
          :class="
            cn(
              'min-h-8 cursor-pointer rounded-full border px-3 py-1 text-body-sm',
              keyword === word
                ? 'border-primary bg-primary text-white'
                : 'border-line bg-white text-ink-soft hover:bg-surface-soft',
            )
          "
          :aria-pressed="keyword === word"
          @click="live.pickKeyword(word)"
        >
          {{ word }}
        </button>
      </div>
    </BaseCard>

    <p
      v-if="stale"
      class="rounded-row border border-notice-line bg-notice-soft px-4 py-3 text-body-sm text-notice-ink"
      role="status"
    >
      최신이 아닐 수 있어요. 새로 받아 오지 못해서 마지막으로 받은 내용을 보여 드려요.
    </p>
    <p v-if="loaded && !error" class="text-body-sm text-ink-muted" aria-live="polite">
      총 {{ items.length }}건
      <span v-if="fetchedAt">· 기준 {{ formatFetchedAt(fetchedAt) }}</span>
    </p>

    <div v-if="loading && !loaded" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="live.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="live.load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 공고가 없어요.">
        <BaseButton v-if="keyword" variant="secondary" @click="live.clearKeyword">
          키워드 지우기
        </BaseButton>
      </BaseEmpty>

      <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

      <ul v-if="visible.length" :class="cn('flex flex-col gap-3', loading && 'opacity-60')">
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
