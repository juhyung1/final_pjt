<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { useDismissible } from '@/composables/useDismissible'
import { notificationTarget, unreadBadgeText } from '../notificationView'
import { useNotifications } from '../composables/useNotifications'
import type { NotificationItem } from '../types/notification'
import NotificationPanel from './NotificationPanel.vue'

// 상단바 알림 벨(Figma "상단바 / 알림 벨" 44×44 + 배지). 누르면 알림 패널이 열린다. 로그인한 동안 60초마다 안 읽은 수를 다시 읽는다.
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const {
  items,
  unreadCount,
  hasError,
  refresh,
  markRead,
  markAllRead,
  startPolling,
  stopPolling,
} = useNotifications()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const button = ref<HTMLButtonElement | null>(null)

useDismissible(
  open,
  root,
  () => (open.value = false),
  () => button.value?.focus(),
)

// 알림 상태 비우기는 벨이 아니라 App.vue 가 계정이 바뀔 때 한다(로그아웃하면 벨이 먼저 사라진다).
watch(
  () => auth.user?.id,
  (id) => {
    if (id !== undefined) startPolling()
  },
  { immediate: true },
)
onBeforeUnmount(stopPolling)
watch(
  () => route.fullPath,
  () => (open.value = false),
)

async function onOpen(item: NotificationItem) {
  open.value = false
  await markRead(item)
  const target = notificationTarget(item)
  if (target) await router.push(target)
}

function viewAll() {
  open.value = false
  void router.push('/notifications')
}

async function toggle() {
  open.value = !open.value
  if (open.value) await refresh()
}

const badge = computed(() => unreadBadgeText(unreadCount.value))
</script>

<template>
  <div ref="root" class="relative">
    <button
      ref="button"
      type="button"
      class="relative flex size-11 items-center justify-center rounded-full text-text hover:bg-neutral-100"
      :aria-label="unreadCount > 0 ? `알림, 안 읽은 알림 ${unreadCount}개` : '알림'"
      :aria-expanded="open"
      @click="toggle"
    >
      <BaseIcon name="bell" />
      <span
        v-if="badge"
        class="absolute top-0.5 left-5.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-white bg-danger-600 px-1.25 font-component text-micro leading-none font-semibold text-white"
        aria-hidden="true"
      >
        {{ badge }}
      </span>
    </button>
    <NotificationPanel
      v-if="open"
      class="absolute top-full right-0 z-header mt-2 w-95 max-md:fixed max-md:inset-x-4 max-md:top-14 max-md:w-auto"
      :items="items"
      :unread-count="unreadCount"
      :has-error="hasError"
      @open="onOpen"
      @read-all="markAllRead"
      @view-all="viewAll"
      @retry="refresh"
    />
  </div>
</template>
