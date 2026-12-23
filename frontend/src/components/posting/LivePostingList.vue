<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import type { LivePosting } from '@/types/posting'
import { cn } from '@/utils/cn'
import LivePostingItem from './LivePostingItem.vue'

// S-19 실시간 공공기관 탭의 결과 카드 목록과 0건 안내. 조건과 쪽은 LivePostingPanel 이 정한다.
interface Props {
  items: LivePosting[]
  /** 거른 뒤의 전체 수. 0 이면 0건 안내를 보인다. */
  total: number
  /** 받은 목록 자체가 비어 있지 않은지(필터 때문에 0건인지 검색어 때문인지 나눈다). */
  hasReceived: boolean
  hasFilter: boolean
  keyword: string
  loading: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'reset'): void; (e: 'clear-keyword'): void }>()
</script>

<template>
  <BaseEmpty
    v-if="total === 0 && !loading"
    title="조건에 맞는 공고가 없어요"
    :message="
      hasReceived
        ? '고용 형태·지역·상시채용 조건을 바꾸거나 초기화해 보세요.'
        : '키워드를 바꾸거나 지우고 다시 찾아 보세요.'
    "
  >
    <BaseButton v-if="hasFilter" variant="secondary" @click="$emit('reset')">
      필터 초기화
    </BaseButton>
    <BaseButton v-else-if="keyword" variant="secondary" @click="$emit('clear-keyword')">
      키워드 지우기
    </BaseButton>
  </BaseEmpty>

  <BaseSkeletonList v-if="loading && !items.length" :count="5" item-class="h-35.5 md:h-26.5" />

  <ul
    v-if="items.length"
    :class="
      cn(
        'flex flex-col gap-3.5 transition-opacity duration-fast ease-out-soft',
        loading && 'opacity-60',
      )
    "
    :aria-busy="loading"
  >
    <li v-for="item in items" :key="item.id"><LivePostingItem :item="item" /></li>
  </ul>
</template>
