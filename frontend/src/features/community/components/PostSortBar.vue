<script setup lang="ts">
import BaseSelect from '@/components/common/BaseSelect.vue'
import { POST_SORTS, toPostSort } from '@/features/community/postSort'
import type { PostSortValue } from '@/types/community'

// S-23 목록 바로 위 줄: 왼쪽은 정렬 고르기, 오른쪽(슬롯)은 글쓰기 버튼(12/23 사용자 결정).
interface Props {
  sort: PostSortValue
}

defineProps<Props>()
defineEmits<{ (e: 'sort', value: PostSortValue): void }>()
</script>

<template>
  <div class="flex items-center justify-between gap-3">
    <div class="w-32">
      <BaseSelect
        :model-value="sort"
        aria-label="정렬"
        @update:model-value="$emit('sort', toPostSort(String($event)))"
      >
        <option v-for="option in POST_SORTS" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </BaseSelect>
    </div>
    <slot />
  </div>
</template>
