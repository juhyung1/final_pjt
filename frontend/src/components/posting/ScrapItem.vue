<script setup lang="ts">
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { savedPostingRoute } from '@/features/posting/savedPosting'
import type { Scrap } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'
import BaseCard from '@/components/common/BaseCard.vue'

// 관심 공고 한 건(Figma 공고 카드 틀: 안쪽 20, 간격 10). 제목·회사·마감일은 저장할 때의 스냅샷이다.
// Figma 에 프레임이 없어 공고 카드 값으로 임시 제작했다(저장 이유·메모 줄과 수정·삭제 글자 버튼이 더해졌다).
// 실시간 공공기관 공고는 "공공기관" 칩이 붙고 제목이 그 상세(/postings/live/:id)로 간다.
interface Props {
  item: Scrap
}

defineProps<Props>()
defineEmits<{
  (e: 'edit'): void
  (e: 'delete'): void
}>()
</script>

<template>
  <BaseCard as="article" padding="md" gap="tight">
    <div class="flex items-center gap-2">
      <span class="text-label font-semibold text-ink-soft">{{ item.company }}</span>
      <BaseChip v-if="item.livePostingId" tone="neutral">공공기관</BaseChip>
      <DeadlineBadge class="ml-auto" :end-date="item.expiresAt" :expired="item.expired" />
    </div>
    <h2 class="font-heading text-lg break-words text-ink">
      <RouterLink class="text-ink no-underline" :to="savedPostingRoute(item)">
        {{ item.title }}
      </RouterLink>
    </h2>
    <p class="text-sm break-words text-ink-soft">저장 이유 · {{ item.reason }}</p>
    <p v-if="item.note" class="text-sm break-words text-ink-soft">메모 · {{ item.note }}</p>
    <div class="flex items-center gap-3">
      <BaseTextButton @click="$emit('edit')">수정</BaseTextButton>
      <BaseTextButton tone="danger" @click="$emit('delete')">삭제</BaseTextButton>
    </div>
  </BaseCard>
</template>
