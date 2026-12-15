<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseRelativeTime from '@/components/common/BaseRelativeTime.vue'
import { notificationActorLabel, notificationKind, notificationTarget } from '../notificationView'
import type { NotificationItem } from '../types/notification'

// Figma "알림 / 항목"(type × read): 종류 아이콘 36 + 종류 글자(12 굵게) + 문구(14, 안 읽음은 굵게) + 시간(12). 안 읽음은 primary-50 바탕과 오른쪽 점.
interface Props {
  item: NotificationItem
}

const { item } = defineProps<Props>()
defineEmits<{ (e: 'open', item: NotificationItem): void }>()
const kind = notificationKind(item.type)
// 이동할 곳이 없어도 알림을 눌러 읽음 처리할 수 있도록 button 의미와 키보드 조작을 유지한다.
const hasTarget = computed(() => notificationTarget(item) !== null)
const actor = computed(() => notificationActorLabel(item))
</script>

<template>
  <button
    type="button"
    :aria-label="!hasTarget ? `알림 읽음 처리: ${item.message}` : undefined"
    :class="
      cn(
        'relative flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-fast ease-out-soft',
        hasTarget && 'hover:bg-neutral-100',
        'focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus',
        !item.readAt && 'bg-primary-50',
      )
    "
    @click="$emit('open', item)"
  >
    <span
      :class="
        cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full',
          kind.circleClass,
          kind.textClass,
        )
      "
    >
      <BaseIcon :name="kind.icon" />
    </span>
    <span :class="cn('flex min-w-0 flex-1 flex-col gap-1', !item.readAt && 'pr-4')">
      <span class="flex flex-wrap items-baseline gap-x-1.5 text-xs">
        <span :class="cn('font-semibold', kind.textClass)">{{ kind.label }}</span>
        <span v-if="actor" class="text-text-muted">{{ actor }}</span>
      </span>
      <span :class="cn('text-sm text-text', !item.readAt && 'font-semibold')">{{
        item.message
      }}</span>
      <BaseRelativeTime class="text-xs text-text-muted" :value="item.createdAt" />
    </span>
    <span
      v-if="!item.readAt"
      class="absolute top-4 right-4 size-2 rounded-full bg-primary-600"
      role="img"
      aria-label="안 읽음"
    />
  </button>
</template>
