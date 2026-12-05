<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import JobCard from '@/components/posting/JobCard.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useJobList } from '@/features/posting/composables/useJobList'
import { cn } from '@/utils/cn'

// S-17 직무 목록. 검색·불러오기는 useJobList 가 맡고 이 파일은 화면을 조립한다.
const jobs = useJobList()
const { keyword, keywordInput, items, loading, loaded, error } = jobs
</script>

<template>
  <div class="flex flex-col gap-4">
    <BasePageHeader
      title="직무"
      description="직무 4종이 하는 일과 필요한 역량을 나란히 살펴봐요."
    />

    <BaseCard as="form" role="search" aria-label="직무 검색" @submit.prevent="jobs.search">
      <div class="flex items-end gap-3">
        <div class="min-w-0 flex-1">
          <BaseInput
            v-model="keywordInput"
            label="검색어"
            type="search"
            placeholder="직무 이름이나 역량으로 찾아요"
          />
        </div>
        <BaseButton type="submit" class="shrink-0">검색</BaseButton>
      </div>
      <div v-if="keyword" class="flex justify-end">
        <BaseButton variant="ghost" size="sm" @click="jobs.resetSearch">검색 초기화</BaseButton>
      </div>
    </BaseCard>

    <p v-if="loaded && !error" class="text-body-sm text-ink-muted" aria-live="polite">
      총 {{ items.length }}개
    </p>

    <div v-if="loading && !loaded" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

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

      <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 직무가 없어요.">
        <BaseButton variant="secondary" @click="jobs.resetSearch">검색 초기화</BaseButton>
      </BaseEmpty>

      <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

      <ul
        v-if="items.length"
        :class="cn('grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4', loading && 'opacity-60')"
        :aria-busy="loading"
      >
        <li v-for="job in items" :key="job.id" class="flex">
          <JobCard :job="job" class="flex-1" />
        </li>
      </ul>
    </template>
  </div>
</template>
