<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseNumberRoll from '@/components/common/BaseNumberRoll.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import NotificationRow from '@/features/notification/components/NotificationRow.vue'
import { useNotifications } from '@/features/notification/composables/useNotifications'
import {
  groupNotifications,
  notificationTarget,
  readDividerId,
} from '@/features/notification/notificationView'
import type { NotificationItem } from '@/features/notification/types/notification'

// S-38 알림 목록(Figma 282:7547): 너비 880 가운데, 제목 + "안 읽은 알림 N개" + 모두 읽음, 오늘·이번 주 묶음(흰 카드), 더 보기.
// 항목을 누르면 읽음 처리 뒤 targetType 에 맞는 화면으로 간다(API 명세 2.15 "type → 이동 화면").
const router = useRouter()
const {
  items,
  unreadCount,
  isLoading,
  hasError,
  isMarkingAll,
  hasMore,
  refresh,
  loadMore,
  markRead,
  markAllRead,
} = useNotifications()
const groups = computed(() => groupNotifications(items.value))
// 안 읽은 알림과 읽은 알림 사이에 "여기까지 읽었어요" 구분선을 넣을 자리(읽은 첫 알림의 id)
const dividerId = computed(() => readDividerId(items.value))

onMounted(refresh)

async function onOpen(item: NotificationItem) {
  await markRead(item)
  const target = notificationTarget(item)
  if (target) await router.push(target)
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-220 flex-col gap-6 pt-3">
    <header class="flex items-start justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="font-heading text-display text-ink">알림</h1>
        <p class="text-sm text-text-muted">
          안 읽은 알림 <BaseNumberRoll :value="unreadCount" />개
        </p>
      </div>
      <BaseButton
        variant="secondary"
        size="sm"
        :disabled="unreadCount === 0"
        :loading="isMarkingAll"
        loading-text="처리 중…"
        @click="markAllRead"
      >
        모두 읽음
      </BaseButton>
    </header>

    <div v-if="hasError && items.length === 0" class="flex flex-col items-center gap-3 py-10">
      <p class="text-sm text-text-muted">알림을 불러오지 못했어요.</p>
      <BaseButton variant="secondary" @click="refresh">다시 시도</BaseButton>
    </div>
    <BaseSkeletonArea v-else-if="isLoading && items.length === 0" class="flex flex-col gap-2">
      <BaseSkeleton size-class="h-5.5 w-16" />
      <BaseSkeleton shape="block" size-class="h-118 md:h-101.5" />
    </BaseSkeletonArea>
    <BaseEmpty
      v-else-if="items.length === 0"
      message="새 알림이 없어요. 팀 피드백, 댓글, 마감 소식이 오면 여기에 알려 드려요."
    >
      <BaseButton variant="secondary" to="/">홈으로 가기</BaseButton>
    </BaseEmpty>

    <section v-for="group in groups" :key="group.period" class="flex flex-col gap-2">
      <h2 class="text-sm text-text-muted">{{ group.period }}</h2>
      <ul class="overflow-hidden rounded-lg border border-border bg-surface">
        <li
          v-for="item in group.items"
          :key="item.id"
          class="not-last:border-b not-last:border-border"
        >
          <p
            v-if="item.id === dividerId"
            class="flex items-center gap-2 bg-surface-soft px-4 py-1.5 text-xs font-semibold text-text-muted"
            role="separator"
          >
            여기까지 읽었어요
          </p>
          <NotificationRow :item="item" @open="onOpen" />
        </li>
      </ul>
    </section>

    <div v-if="hasMore" class="flex justify-center">
      <BaseButton
        variant="secondary"
        :loading="isLoading"
        loading-text="불러오는 중…"
        @click="loadMore"
        >더 보기</BaseButton
      >
    </div>
  </div>
</template>
