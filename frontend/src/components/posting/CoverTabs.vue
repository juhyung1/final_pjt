<script setup lang="ts">
import { cn } from '@/utils/cn'

// S-35 탭: 초안 만들기 / 내 글 첨삭. 두 탭이 같은 패널(#panel)을 가리킨다.
interface Props {
  isReview: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'select', name: 'draft' | 'review'): void }>()

const TAB =
  'min-h-10 cursor-pointer border-0 border-b-2 bg-transparent px-4 py-2 text-sm font-semibold'
</script>

<template>
  <div class="flex gap-1 border-b border-line" role="tablist" aria-label="자소서 도우미">
    <button
      id="tab-draft"
      :class="
        cn(
          TAB,
          !isReview ? 'border-primary-600 text-primary-800' : 'border-transparent text-ink-soft',
        )
      "
      type="button"
      role="tab"
      :aria-selected="!isReview"
      aria-controls="panel"
      @click="$emit('select', 'draft')"
    >
      초안 만들기
    </button>
    <button
      id="tab-review"
      :class="
        cn(
          TAB,
          isReview ? 'border-primary-600 text-primary-800' : 'border-transparent text-ink-soft',
        )
      "
      type="button"
      role="tab"
      :aria-selected="isReview"
      aria-controls="panel"
      @click="$emit('select', 'review')"
    >
      내 글 첨삭
    </button>
  </div>
</template>
