<script setup lang="ts">
import { formatShortRange } from '@/utils/shortDate'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { RawChallengeSummary } from '@/types/challenge'

// A-03 목록의 챌린지 한 줄: 제목(상세 링크)과 "12/01 - 12/21", 오른쪽 빨간 "삭제" 글자 버튼.
interface Props {
  item: RawChallengeSummary
}

defineProps<Props>()
defineEmits<{ (e: 'delete', item: RawChallengeSummary): void }>()
</script>

<template>
  <div class="flex items-center gap-3 py-3">
    <div class="min-w-0 flex-1">
      <RouterLink
        class="block truncate text-label font-bold text-ink no-underline hover:underline"
        :to="{ name: 'ChallengeDetail', params: { id: item.id } }"
      >
        {{ item.title }}
      </RouterLink>
      <p class="mt-0.5 text-xs text-text-muted">
        {{ formatShortRange(item.startDate ?? '', item.endDate ?? '') }}
      </p>
    </div>
    <BaseTextButton
      tone="danger"
      size="sm"
      :aria-label="`${item.title} 삭제`"
      @click="$emit('delete', item)"
    >
      삭제
    </BaseTextButton>
  </div>
</template>
