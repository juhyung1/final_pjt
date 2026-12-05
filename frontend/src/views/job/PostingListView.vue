<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import LivePostingPanel from '@/components/posting/LivePostingPanel.vue'
import PostingCard from '@/components/posting/PostingCard.vue'
import PostingKindTabs from '@/components/posting/PostingKindTabs.vue'
import PostingSearchForm from '@/components/posting/PostingSearchForm.vue'
import LoadError from '@/components/record/LoadError.vue'
import { usePostingList } from '@/features/posting/composables/usePostingList'
import { cn } from '@/utils/cn'

// S-19 공고 검색. 조건·쪽·불러오기는 usePostingList 가 맡고 이 파일은 화면을 조립한다.
const list = usePostingList()
const {
  auth,
  isLive,
  filters,
  page,
  hasFilter,
  keywordInput,
  loginLink,
  roles,
  items,
  totalElements,
  totalPages,
  loading,
  loaded,
  error,
} = list
</script>

<template>
  <div class="flex flex-col gap-4">
    <BasePageHeader title="공고 검색">
      <PostingKindTabs :is-live="isLive" @select="list.selectTab" />
    </BasePageHeader>

    <LivePostingPanel v-if="isLive" />

    <template v-else>
      <BaseChip v-if="filters.competencyId" class="gap-1 self-start pr-1">
        <span class="min-w-0 break-words">역량: {{ filters.competencyName || '선택한 역량' }}</span>
        <BaseTextButton aria-label="역량 조건 빼기" @click="list.clearCompetency">×</BaseTextButton>
      </BaseChip>

      <PostingSearchForm
        v-model:keyword="keywordInput"
        :filters="filters"
        :roles="roles"
        :has-filter="hasFilter"
        :is-logged-in="auth.isLoggedIn"
        :login-link="loginLink"
        @search="list.search"
        @change="list.setQuery"
        @select-skill="list.selectSkill"
        @clear-skill="list.clearSkill"
        @reset="list.resetFilters"
      />

      <p v-if="loaded && !error" class="text-body-sm text-ink-muted" aria-live="polite">
        총 {{ totalElements }}건
      </p>

      <div v-if="loading && !loaded" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

      <LoadError
        v-else-if="error && !loaded"
        :message="error.message"
        :request-id="error.requestId"
      >
        <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
      </LoadError>

      <template v-else>
        <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
          <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
        </LoadError>

        <BaseEmpty
          v-else-if="items.length === 0 && !loading && !hasFilter"
          message="등록된 공고가 아직 없어요."
        />

        <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 공고가 없어요.">
          <BaseButton variant="secondary" @click="list.resetFilters">필터 초기화</BaseButton>
        </BaseEmpty>

        <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

        <ul
          v-if="items.length"
          :class="cn('flex flex-col gap-3', loading && 'opacity-60')"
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
    </template>
  </div>
</template>
