<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { EXPERIENCE_TYPES } from '@/api/experiences'
import BaseAppliedFilters from '@/components/common/BaseAppliedFilters.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseNumberRoll from '@/components/common/BaseNumberRoll.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LoadError from '@/components/record/LoadError.vue'
import ExperienceFilterBar from '@/features/experience/components/ExperienceFilterBar.vue'
import ExperienceSearchDraft from '@/features/experience/components/ExperienceSearchDraft.vue'
import ExperienceListItem from '@/features/experience/components/ExperienceListItem.vue'
import { experienceFilterChips, withoutChip } from '@/features/experience/experienceFilterChips'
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

// 적용한 조건 칩. × 는 그 조건만(기간은 시작·끝 함께), "전체 해제"는 필터 초기화와 같다. 값은 주소 쿼리가 진짜라 apply 로 주소를 바꾼다.
const appliedChips = computed(() =>
  experienceFilterChips(filters, {
    types: EXPERIENCE_TYPES,
    competencies: competencyOptions.value,
  }),
)
function removeApplied(key: 'period' | 'type' | 'competencyId') {
  Object.assign(filters, withoutChip(filters, key))
  list.applyFilters()
}

// 필터 카드는 접혀 있고 "필터 (N)" 버튼으로 연다(12/23 사용자 결정: PC 도 같다). 고르면 바로 목록이 바뀐다.
const isFilterOpen = ref(false)
// 쪽·조건이 바뀌어 목록 내용이 달라질 때만 바뀌는 키(150ms 로 사라졌다 나타난다). 같은 목록을 다시 불러온 경우에는 그대로다.
const listKey = computed(
  () => `${items.value[0]?.id ?? ''}:${items.value.length}:${items.value.at(-1)?.id ?? ''}`,
)
// 목업의 검색칸·직무 칩은 서버 조건이 없어 모양만 있다. 뺄지 정할 때까지 개발 서버에서만 보인다(배포 빌드에는 나오지 않는다).
const showSearchDraft = import.meta.env.DEV
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- 1100px 부터는 버튼을 첫 내용 줄의 오른쪽 끝에 겹쳐 놓는다(DOM 순서는 버튼이 먼저, 사본 없음). -->
    <!-- 첫 줄은 왼쪽의 필터 버튼이라 겹치지 않고, 펼친 필터는 그 아래에서 폭을 다 쓴다. -->
    <div class="relative flex flex-col gap-6">
      <BasePageHeader
        title="경험 목록"
        class="min-[1100px]:absolute min-[1100px]:top-0 min-[1100px]:right-0 min-[1100px]:z-10"
      >
        <BaseButton variant="create" :to="{ name: 'ExperienceNew' }">기록 작성</BaseButton>
      </BasePageHeader>

      <!-- 개발 서버에만 있는 초안 줄은 오른쪽 버튼 자리를 비운다 -->
      <ExperienceSearchDraft v-if="showSearchDraft" class="min-[1100px]:pr-36" />

      <div data-tour="experience-filter">
        <BaseButton
          variant="secondary"
          aria-controls="experience-filter"
          :aria-expanded="isFilterOpen"
          @click="isFilterOpen = !isFilterOpen"
        >
          필터 ({{ appliedChips.length }})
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
    </div>
    <BaseAppliedFilters
      :chips="appliedChips"
      @remove="removeApplied($event as 'period' | 'type' | 'competencyId')"
      @clear="list.resetFilters"
    />

    <p v-if="loaded && !error" class="flex items-center gap-2" aria-live="polite">
      <strong class="text-md font-bold text-ink"
        ><BaseNumberRoll :value="totalElements" />건</strong
      >
      <span class="text-label text-ink-muted">최신 날짜 먼저</span>
    </p>
    <BaseSkeleton v-else-if="!error" size-class="h-6 w-40" />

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

        <Transition name="fade-fast" mode="out-in">
          <ul
            v-if="items.length"
            :key="listKey"
            data-tour="experience-list"
            :class="
              cn(
                'flex flex-col divide-y divide-line-soft overflow-hidden rounded-lg border border-line-card bg-surface transition-opacity duration-fast ease-out-soft',
                loading && 'opacity-60',
              )
            "
            :aria-busy="loading"
          >
            <li v-for="item in items" :key="item.id"><ExperienceListItem :item="item" /></li>
          </ul>
        </Transition>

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
