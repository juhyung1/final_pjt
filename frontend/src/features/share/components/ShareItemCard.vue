<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { dateTimeText, shareActions, shareFlagLabels, shareStatusOf } from '@/api/shareRules'
import type { ShareItem } from '@/types/share'

// 공유 목록 한 줄(S-31): 직무·상태·기한·공개 범위·열람 수와 회수·링크 다시 만들기 버튼.
interface Props {
  item: ShareItem
}

const { item } = defineProps<Props>()
defineEmits<{ (e: 'revoke', item: ShareItem): void; (e: 'renew', item: ShareItem): void }>()

function statusText(share: ShareItem): string {
  if (share.status === 'OPEN') return `${dateTimeText(share.expiresAt)}까지`
  if (share.status === 'EXPIRED') return `${dateTimeText(share.expiresAt)}에 만료됐어요`
  return '회수한 링크예요'
}

function viewText(share: ShareItem): string {
  return share.viewCount > 0
    ? `${share.viewCount}번 열렸어요 (마지막 ${dateTimeText(share.lastViewedAt)})`
    : '아직 열어 본 사람이 없어요'
}
</script>

<template>
  <BaseCard as="div">
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="font-heading text-body-lg font-bold text-ink">{{ item.jobRole.name }}</h2>
      <BaseChip :tone="shareStatusOf(item.status).tone">
        {{ shareStatusOf(item.status).label }}
      </BaseChip>
    </div>
    <p class="text-body-sm wrap-anywhere text-ink">{{ statusText(item) }}</p>
    <p class="text-body-sm wrap-anywhere text-ink-muted">
      {{ shareFlagLabels(item).join(' · ') }} · 만든 때 {{ dateTimeText(item.createdAt) }}
    </p>
    <p class="text-body-sm wrap-anywhere text-ink-muted">{{ viewText(item) }}</p>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        v-if="shareActions(item).canRevoke"
        size="sm"
        variant="danger"
        @click="$emit('revoke', item)"
      >
        회수
      </BaseButton>
      <BaseButton size="sm" variant="secondary" @click="$emit('renew', item)">
        링크 다시 만들기
      </BaseButton>
    </div>
  </BaseCard>
</template>
