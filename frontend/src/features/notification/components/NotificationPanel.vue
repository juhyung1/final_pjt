<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import type { NotificationItem } from '../types/notification'
import NotificationRow from './NotificationRow.vue'

// Figma "알림 / 드롭다운 패널 · 12/04 결정 반영"(state=list·empty): 380 너비, 모서리 12, shadow-lg.
// 머리말(알림 + 모두 읽음) · 최근 알림 4개 · 아래쪽 "알림 전체 보기". 알림이 없으면 벨 아이콘과 안내 문구.
// 좁은 화면에서는 부른 쪽이 화면 너비에 맞춰 놓는다. "실시간 연결 끊김" 띠는 SSE 를 안 붙여서 만들지 않았다.
interface Props {
  items: readonly NotificationItem[]
  unreadCount: number
  hasError: boolean
  isMarkingAll?: boolean
}

const { items, unreadCount, hasError, isMarkingAll = false } = defineProps<Props>()
defineEmits<{
  (e: 'open', item: NotificationItem): void
  (e: 'read-all'): void
  (e: 'view-all'): void
  (e: 'retry'): void
}>()

const recent = computed(() => items.slice(0, 4))
</script>

<template>
  <div
    role="dialog"
    aria-label="알림"
    class="flex flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-lg"
  >
    <div class="flex items-center justify-between border-b border-border px-4 py-3">
      <h2 class="font-body text-md font-bold text-text">알림</h2>
      <BaseButton
        variant="ghost"
        size="sm"
        :disabled="unreadCount === 0"
        :loading="isMarkingAll"
        loading-text="처리 중…"
        @click="$emit('read-all')"
      >
        모두 읽음
      </BaseButton>
    </div>

    <div v-if="hasError" class="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p class="text-sm font-semibold text-text">알림을 불러오지 못했어요</p>
      <BaseButton variant="secondary" size="sm" @click="$emit('retry')">다시 시도</BaseButton>
    </div>
    <div
      v-else-if="recent.length === 0"
      class="flex flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <span
        class="flex size-11 items-center justify-center rounded-full bg-neutral-100 text-text-muted"
      >
        <BaseIcon name="bell" />
      </span>
      <p class="text-sm font-semibold text-text">새 알림이 없어요</p>
      <p class="text-xs text-text-muted">팀 피드백, 댓글, 마감 소식이 오면 여기에 알려 드려요</p>
    </div>
    <ul v-else class="divide-y divide-line-soft px-2">
      <li v-for="item in recent" :key="item.id">
        <NotificationRow :item="item" @open="$emit('open', $event)" />
      </li>
    </ul>

    <div class="flex items-center border-t border-border px-4 py-2">
      <BaseButton variant="ghost" size="sm" @click="$emit('view-all')">알림 전체 보기</BaseButton>
    </div>
  </div>
</template>
