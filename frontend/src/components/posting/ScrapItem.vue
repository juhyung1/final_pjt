<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { Scrap } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// 관심 공고 한 건. 제목·회사·마감일은 저장할 때의 스냅샷이다.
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
  <BaseCard>
    <p class="text-body-sm break-words text-ink-soft">{{ item.company }}</p>
    <h2 class="font-heading text-title-sm font-semibold break-words text-ink">
      <RouterLink class="text-ink no-underline" :to="`/postings/${item.postingId}`">{{
        item.title
      }}</RouterLink>
    </h2>
    <p><DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" /></p>
    <p class="text-body-sm break-words text-ink">저장 이유: {{ item.reason }}</p>
    <p v-if="item.note" class="text-body-sm break-words text-ink">메모: {{ item.note }}</p>
    <div class="flex items-center gap-2">
      <BaseButton variant="secondary" size="sm" @click="$emit('edit')">수정</BaseButton>
      <BaseButton variant="secondary" size="sm" @click="$emit('delete')">삭제</BaseButton>
    </div>
  </BaseCard>
</template>
