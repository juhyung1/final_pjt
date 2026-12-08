<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ExperienceFilterBar from '@/features/experience/components/ExperienceFilterBar.vue'
import ExperienceListItem from '@/features/experience/components/ExperienceListItem.vue'
import { useExperienceList } from '@/features/experience/composables/useExperienceList'
import { cn } from '@/utils/cn'

// S-06 경험 기록 목록. 필터·페이지·불러오기는 useExperienceList 가 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const list = useExperienceList()
const {
  filters,
  page,
  items,
  totalElements,
  totalPages,
  loading,
  loaded,
  error,
  competencyOptions,
  rangeError,
  hasFilter,
} = list
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader
      eyebrow="경험 기록"
      title="경험 기록"
      description="내 기록을 기간·종류·역량으로 거르고 찾아요."
    >
      <BaseButton :to="{ name: 'ExperienceNew' }">+ 기록 작성</BaseButton>
      <BaseButton variant="ghost" :to="{ name: 'Team' }">내 팀 보기</BaseButton>
    </BasePageHeader>

    <ExperienceFilterBar
      v-model="filters"
      :competency-options="competencyOptions"
      :range-error="rangeError"
      :has-filter="hasFilter"
      @apply="list.applyFilters"
      @reset="list.resetFilters"
    />

    <p v-if="loaded && !error" class="flex items-center gap-2" aria-live="polite">
      <strong class="text-md font-bold text-ink">{{ totalElements }}건</strong>
      <span class="text-label text-ink-muted">최신 날짜 먼저</span>
    </p>

    <LoadingSwap :loading="loading && !loaded" class="flex flex-col gap-6">
      <template #skeleton><BaseSkeletonList :count="4" item-class="h-24" /></template>

      <LoadError v-if="error && !loaded" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
      </LoadError>

      <template v-else>
        <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
          <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
        </LoadError>

        <BaseEmpty
          v-else-if="items.length === 0 && !loading && !hasFilter"
          message="아직 기록이 없어요."
        >
          <BaseButton @click="router.push({ name: 'ExperienceNew' })">첫 경험 기록하기</BaseButton>
        </BaseEmpty>

        <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 항목이 없어요.">
          <BaseButton variant="secondary" @click="list.resetFilters">필터 초기화</BaseButton>
        </BaseEmpty>

        <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

        <ul
          v-if="items.length"
          :class="
            cn(
              'flex flex-col gap-3 transition-opacity duration-fast ease-out-soft',
              loading && 'opacity-60',
            )
          "
          :aria-busy="loading"
        >
          <li v-for="item in items" :key="item.id"><ExperienceListItem :item="item" /></li>
        </ul>

        <BasePager
          v-if="totalPages > 1"
          :page="page"
          :total-pages="totalPages"
          @change="list.goToPage"
        />
      </template>
    </LoadingSwap>
  </div>
</template>
