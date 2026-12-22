<script setup lang="ts">
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import { POST_SORTS } from '@/features/community/postSort'
import type { PostSortValue } from '@/types/community'

// S-23 목록 표 바로 위 오른쪽의 "정렬" 토글(공고 결과 머리 줄 PostingResultHeader 와 같은 모양).
// 좁은 화면에서는 "정렬" 글자와 토글이 두 줄로 나뉜다(토글 자체는 줄바꿈하지 않는다).
interface Props {
  sort: PostSortValue
}

defineProps<Props>()
defineEmits<{ (e: 'sort', value: PostSortValue): void }>()
</script>

<template>
  <div class="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
    <span class="text-label font-semibold text-ink-soft">정렬</span>
    <BaseToggleGroup
      label="정렬"
      size="sm"
      :options="POST_SORTS"
      :model-value="sort"
      @update:model-value="$emit('sort', $event)"
    />
  </div>
</template>
