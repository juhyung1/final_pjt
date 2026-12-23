<script setup lang="ts">
import { LIVE_KEYWORDS } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { sortRegionOptions, type LiveFilterOption } from '@/features/posting/liveFilter'
import { cn } from '@/utils/cn'
import FilterCheckbox from './FilterCheckbox.vue'

// S-19 실시간 공공기관 탭의 필터 카드(12/21 QA: 등록 공고 필터 카드와 같은 틀, 검색창의 깔때기 버튼으로 연다).
// 추천 키워드 · 고용 형태 · 지역 · 상시채용. 고용 형태·지역 값은 받은 공고에서 모은 것이고(공고 수 표시), 조건은 주소 쿼리가 진짜 값이다.
interface Props {
  activeKeyword: string
  hireTypes: string[]
  regions: string[]
  alwaysOpen: boolean
  hireOptions: LiveFilterOption[]
  regionOptions: LiveFilterOption[]
}

defineProps<Props>()
defineEmits<{
  (e: 'pick', word: string): void
  (e: 'toggle', key: 'hire' | 'region', value: string, on: boolean): void
  (e: 'toggle-always', on: boolean): void
  (e: 'clear-regions'): void
  (e: 'reset'): void
  (e: 'close'): void
}>()

const REGION =
  'flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-md border px-1 text-sm transition-colors duration-fast ease-out-soft max-md:min-h-11'
const REGION_ON = 'border-primary-600 bg-primary-50 font-semibold text-primary-800'
const REGION_OFF = 'border-line bg-surface text-ink-soft hover:border-primary-300'
</script>

<template>
  <BaseCard
    as="form"
    gap="loose"
    class="w-full shrink-0 self-start"
    aria-label="실시간 공고 필터"
    @submit.prevent
  >
    <div class="flex items-center gap-3">
      <h2 class="mr-auto font-heading text-title-sm text-ink">필터</h2>
      <BaseTextButton @click="$emit('reset')">필터 초기화</BaseTextButton>
      <button
        type="button"
        class="-mr-2 flex size-8 cursor-pointer items-center justify-center rounded-md text-xl text-text-muted hover:bg-neutral-100"
        aria-label="필터 닫기"
        @click="$emit('close')"
      >
        ×
      </button>
    </div>

    <fieldset class="flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend class="mb-2 text-sm font-semibold text-text">추천 키워드</legend>
      <div class="flex flex-wrap gap-1.5">
        <BaseButton
          v-for="word in LIVE_KEYWORDS"
          :key="word"
          size="sm"
          :variant="activeKeyword === word ? 'primary' : 'secondary'"
          :aria-pressed="activeKeyword === word"
          @click="$emit('pick', word)"
        >
          {{ word }}
        </BaseButton>
      </div>
    </fieldset>

    <fieldset v-if="hireOptions.length" class="flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend class="mb-2 text-sm font-semibold text-text">고용 형태</legend>
      <FilterCheckbox
        v-for="option in hireOptions"
        :key="option.value"
        :label="`${option.value} (${option.count})`"
        :model-value="hireTypes.includes(option.value)"
        @update:model-value="$emit('toggle', 'hire', option.value, $event)"
      />
    </fieldset>

    <!-- 지역: 채용 사이트처럼 칸으로 놓고 여러 곳을 고른다. "전국"은 지역 조건을 모두 푼다. -->
    <fieldset v-if="regionOptions.length" class="flex min-w-0 flex-col border-0 p-0">
      <legend class="mb-2 text-sm font-semibold text-text">지역</legend>
      <div class="grid grid-cols-4 gap-1.5 sm:grid-cols-4">
        <button
          type="button"
          :class="cn(REGION, regions.length === 0 ? REGION_ON : REGION_OFF)"
          :aria-pressed="regions.length === 0"
          @click="$emit('clear-regions')"
        >
          전국
        </button>
        <button
          v-for="option in sortRegionOptions(regionOptions)"
          :key="option.value"
          type="button"
          :class="cn(REGION, regions.includes(option.value) ? REGION_ON : REGION_OFF)"
          :aria-pressed="regions.includes(option.value)"
          :aria-label="`${option.value} ${option.count}건`"
          @click="$emit('toggle', 'region', option.value, !regions.includes(option.value))"
        >
          <span class="min-w-0 truncate">{{ option.value }}</span>
          <span class="text-xs font-normal opacity-80">{{ option.count }}</span>
        </button>
      </div>
    </fieldset>

    <FilterCheckbox
      label="상시채용"
      :model-value="alwaysOpen"
      @update:model-value="$emit('toggle-always', $event)"
    />

    <p class="text-xs text-text-muted">
      공공기관 채용정보(NCS 정보통신 분야)를 보여 줘요. 카드를 누르면 상세 내용이 열려요.
    </p>
  </BaseCard>
</template>
