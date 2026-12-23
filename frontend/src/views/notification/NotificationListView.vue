<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import { useQueryState } from '@/composables/useQueryState'
import NotificationRow from '@/features/notification/components/NotificationRow.vue'
import { useNotifications } from '@/features/notification/composables/useNotifications'
import { useUnreadNotifications } from '@/features/notification/composables/useUnreadNotifications'
import { groupNotifications, notificationTarget } from '@/features/notification/notificationView'
import type { NotificationItem } from '@/features/notification/types/notification'
import type { Option } from '@/types/common'
import { parseOneOf } from '@/utils/queryState'

// S-38 알림 목록(목업 notifications.html, 12/23): 밑줄 탭 "전체 / 안 읽음", 오른쪽 모두 읽음, 상자 없이 오늘·어제·이번 주 묶음의 줄, 더 보기.
// 항목을 누르면 읽음 처리 뒤 targetType 에 맞는 화면으로 간다(API 명세 2.15 "type → 이동 화면").
type Tab = 'all' | 'unread'
const TABS: Option<Tab>[] = [
  { value: 'all', label: '전체' },
  { value: 'unread', label: '안 읽음' },
]
const router = useRouter()
const tab = useQueryState<Tab>('tab', {
  fallback: 'all',
  parse: (raw) => parseOneOf<Tab>(raw, ['all', 'unread'], 'all'),
  serialize: String,
})
const isUnread = computed(() => tab.value === 'unread')
const all = useNotifications()
const { unreadCount, isMarkingAll } = all
const unread = useUnreadNotifications(isUnread, unreadCount)

const list = computed(() => (isUnread.value ? unread : all))
const items = computed(() => list.value.items.value)
const isLoading = computed(() => list.value.isLoading.value)
const hasError = computed(() => list.value.hasError.value)
const groups = computed(() => groupNotifications(items.value))
const retry = () => (isUnread.value ? unread.load() : all.refresh())

onMounted(all.refresh)

// 초대에 답하면 그 알림이 지워진다. 전체 목록은 초대 버튼이 다시 읽고, 안 읽음 목록은 여기서 다시 읽는다.
function onAnswered() {
  if (isUnread.value) void unread.load()
}

async function onOpen(item: NotificationItem) {
  await all.markRead(item)
  const target = notificationTarget(item)
  if (target) await router.push(target)
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-220 flex-col gap-6">
    <BasePageHeader title="알림" show-title />
    <div class="flex items-center justify-between gap-3 border-b border-line">
      <ExperimentStatusTabs
        class="-mb-px border-b-0"
        label="알림 보기"
        :options="TABS"
        :counts="{ unread: unreadCount || null }"
        :model-value="tab"
        @update:model-value="tab = $event as Tab"
      />
      <BaseButton
        variant="ghost"
        size="sm"
        :disabled="unreadCount === 0"
        :loading="isMarkingAll"
        loading-text="처리 중…"
        @click="all.markAllRead"
      >
        모두 읽음
      </BaseButton>
    </div>

    <div v-if="hasError && !items.length" class="flex flex-col items-center gap-3 py-10">
      <p class="text-sm text-text-muted" role="alert">알림을 불러오지 못했어요.</p>
      <BaseButton variant="secondary" @click="retry">다시 시도</BaseButton>
    </div>
    <BaseSkeletonList
      v-else-if="isLoading && !items.length"
      :count="4"
      item-class="h-16"
      gap-class="gap-2"
    />
    <BaseEmpty v-else-if="!items.length && isUnread" message="안 읽은 알림이 없어요." />
    <BaseEmpty
      v-else-if="!items.length"
      message="새 알림이 없어요. 팀 피드백, 댓글, 마감 소식이 오면 여기에 알려 드려요."
    >
      <BaseButton variant="secondary" to="/">홈으로 가기</BaseButton>
    </BaseEmpty>

    <section v-for="group in groups" :key="group.period" class="flex flex-col gap-1">
      <h2 class="text-label text-ink-muted">{{ group.period }}</h2>
      <ul class="divide-y divide-line-soft">
        <li v-for="item in group.items" :key="item.id">
          <NotificationRow :item="item" @open="onOpen" @answered="onAnswered" />
        </li>
      </ul>
    </section>

    <div v-if="list.hasMore.value" class="flex justify-center">
      <BaseButton
        variant="secondary"
        :loading="isLoading"
        loading-text="불러오는 중…"
        @click="list.loadMore()"
        >더 보기</BaseButton
      >
    </div>
  </div>
</template>
