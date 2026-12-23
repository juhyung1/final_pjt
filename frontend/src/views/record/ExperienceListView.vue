<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { EXPERIENCE_TYPES } from '@/api/experiences'
import BaseAppliedFilters from '@/components/common/BaseAppliedFilters.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LoadError from '@/components/record/LoadError.vue'
import ExperienceFilterBar from '@/features/experience/components/ExperienceFilterBar.vue'
import ExperienceSearchRow from '@/features/experience/components/ExperienceSearchRow.vue'
import ExperienceListSummary from '@/features/experience/components/ExperienceListSummary.vue'
import ExperienceRows from '@/features/experience/components/ExperienceRows.vue'
import {
  experienceFilterChips,
  panelFilterCount,
  withoutChip,
  type ExperienceFilterChip,
} from '@/features/experience/experienceFilterChips'
import { useCompetencyMarks } from '@/features/experience/composables/useCompetencyMarks'
import { useExperienceList } from '@/features/experience/composables/useExperienceList'

// S-06 경험 기록 목록. 필터·페이지·불러오기는 useExperienceList 가 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const list = useExperienceList()
const { roles, rolesLoading, marksLoading, marks, legend } = useCompetencyMarks()
const {
  filters,
  keywordInput,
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

// 적용한 조건 칩. × 는 그 조건만(기간은 시작·끝 함께), "전체 해제"는 필터 초기화와 같다. 값은 주소 쿼리가 진짜라 apply 로 주소를 바꾼다.
const appliedChips = computed(() =>
  experienceFilterChips(filters, {
    types: EXPERIENCE_TYPES,
    competencies: competencyOptions.value,
    roles: roles.value,
  }),
)
function removeApplied(key: ExperienceFilterChip['key']) {
  Object.assign(filters, withoutChip(filters, key))
  list.applyFilters()
}

// 필터 카드는 접혀 있고 "필터 (N)" 버튼으로 연다(12/23 사용자 결정: PC 도 같다). 고르면 바로 목록이 바뀐다.
const isFilterOpen = ref(false)
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- 1100px 부터는 버튼을 검색 줄의 오른쪽 끝에 놓는다(DOM 순서는 버튼이 먼저, 사본 없음). -->
    <div
      class="flex flex-col gap-6 min-[1100px]:flex-row min-[1100px]:items-start min-[1100px]:gap-3"
    >
      <BasePageHeader title="경험 목록" class="min-[1100px]:order-last min-[1100px]:shrink-0">
        <BaseButton variant="create" :to="{ name: 'ExperienceNew' }">기록 작성</BaseButton>
      </BasePageHeader>

      <ExperienceSearchRow
        v-model:keyword="keywordInput"
        class="min-w-0 min-[1100px]:flex-1"
        :roles="roles"
        :roles-loading="rolesLoading"
        :job-role-id="filters.jobRoleId"
        @search="list.search"
        @reset="list.resetFilters"
        @select-role="list.selectRole"
      />
    </div>

    <div data-tour="experience-filter">
      <BaseButton
        variant="secondary"
        aria-controls="experience-filter"
        :aria-expanded="isFilterOpen"
        @click="isFilterOpen = !isFilterOpen"
      >
        필터 ({{ panelFilterCount(appliedChips) }})
      </BaseButton>
      <BaseCollapse id="experience-filter" :open="isFilterOpen" class="pt-2">
        <ExperienceFilterBar
          v-model="filters"
          :competency-options="competencyOptions"
          :range-error="rangeError"
          :has-filter="hasFilter"
          @apply="list.applyFilters"
          @reset="list.resetFilters"
        />
      </BaseCollapse>
    </div>
    <BaseAppliedFilters
      :chips="appliedChips"
      @remove="removeApplied($event as ExperienceFilterChip['key'])"
      @clear="list.resetFilters"
    />

    <ExperienceListSummary
      v-if="!error"
      :total="loaded ? totalElements : null"
      :has-items="items.length > 0"
      :legend="marksLoading ? null : legend"
    />

    <LoadingSwap :loading="loading && !loaded" class="flex flex-col gap-6">
      <template #skeleton>
        <BaseSkeletonList :count="1" item-class="h-158 min-[380px]:h-134 sm:h-113" />
      </template>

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
          <BaseButton variant="create" @click="router.push({ name: 'ExperienceNew' })"
            >첫 경험 기록하기</BaseButton
          >
        </BaseEmpty>

        <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 기록이 없어요.">
          <BaseButton variant="secondary" @click="list.resetFilters">필터 초기화</BaseButton>
        </BaseEmpty>

        <BaseSkeletonList
          v-if="loading && !items.length"
          :count="1"
          item-class="h-158 min-[380px]:h-134 sm:h-113"
        />

        <ExperienceRows :items="items" :marks="marks" :loading="loading" />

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
