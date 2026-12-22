<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import JobCompareBar from '@/features/jobCompare/components/JobCompareBar.vue'
import JobCard from '@/components/posting/JobCard.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useCompareSelection } from '@/features/jobCompare/composables/useCompareSelection'
import { useJobList } from '@/features/posting/composables/useJobList'
import { cn } from '@/utils/cn'

// S-17 직무 목록. 검색·불러오기는 useJobList 가 맡고 이 파일은 화면을 조립한다.
const route = useRoute()
// 메뉴 "직무 비교"도 이 화면에서 두 직무를 고르며 시작한다(?mode=compare). 제목은 누른 메뉴 이름과 같다.
const title = computed(() => (route.query.mode === 'compare' ? '직무 비교' : '직무 목록'))
const jobs = useJobList()
const { keyword, keywordInput, items, loading, loaded, error } = jobs
// D4 직무 비교: 카드의 체크박스로 직무 두 개를 골라 S-39 로 간다.
const compare = useCompareSelection()
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader :title="title" />

    <div data-tour="job-search">
      <BaseSearchBar
        v-model="keywordInput"
        label="직무 검색"
        recent-scope="job"
        placeholder="직무·역량 검색 (예: API)"
        @search="jobs.search"
      />
    </div>

    <JobCompareBar
      data-tour="job-compare"
      v-if="loaded || compare.selected.value.length"
      :selected="compare.selected.value"
      :state="compare.state.value"
      :login-to="compare.loginTarget.value"
      @remove="compare.remove"
      @compare="compare.go"
    />

    <div
      v-if="loading && !loaded"
      role="status"
      class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <span class="sr-only">불러오는 중</span>
      <BaseSkeleton v-for="n in 8" :key="n" shape="block" size-class="h-32" />
    </div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="jobs.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="jobs.load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="items.length === 0 && !loading && !keyword"
        message="아직 등록된 직무가 없어요."
      />

      <BaseEmpty
        v-else-if="items.length === 0 && !loading"
        title="조건에 맞는 직무가 없어요"
        message="다른 직무 이름이나 역량으로 다시 찾아 보세요."
      >
        <BaseButton variant="secondary" @click="jobs.resetSearch">검색 초기화</BaseButton>
      </BaseEmpty>

      <BaseSkeletonList v-if="loading && !items.length" item-class="h-32" />

      <ul
        v-if="items.length"
        :class="
          cn(
            'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 transition-opacity duration-fast ease-out-soft',
            loading && 'opacity-60',
          )
        "
        :aria-busy="loading"
      >
        <li v-for="job in items" :key="job.id" class="flex">
          <JobCard
            :job="job"
            class="flex-1"
            selectable
            :selected="compare.isSelected(job.id)"
            :locked="compare.isLocked(job.id)"
            @toggle="compare.toggle(job)"
          />
        </li>
      </ul>
    </template>
  </div>
</template>
