<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { cn } from '@/utils/cn'
import { useAuthStore } from '@/stores/auth'
import BaseTooltip from '@/components/common/BaseTooltip.vue'
import { useDismissible } from '@/composables/useDismissible'
import { notificationTarget, unreadBadgeText } from '../notificationView'
import { useNotifications } from '../composables/useNotifications'
import type { NotificationItem } from '../types/notification'
import NotificationBellFace from './NotificationBellFace.vue'
import NotificationPanel from './NotificationPanel.vue'

// 상단바 알림 벨(Figma "상단바 / 알림 벨" 44×44 + 배지). 누르면 알림 패널이 열린다. 로그인한 동안 60초마다 안 읽은 수를 다시 읽는다.
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const {
  items,
  unreadCount,
  hasError,
  isMarkingAll,
  arrivalSeq,
  attention,
  acknowledgeArrivals,
  noteArrivalSeen,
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
  if (!open.value) return
  acknowledgeArrivals()
  await refresh()
}

const badge = computed(() => unreadBadgeText(unreadCount.value))

// 새 알림이 도착하면 종이 크게 흔들리고 원이 퍼지며, 확인할 때까지 몇 초마다 되풀이한다(규칙은 arrivalAttention.ts).
// 알림을 읽어 수가 줄거나 처음 읽어 올 때는 움직이지 않는다. 움직임 줄이기를 켠 사람에게는 색·테두리 표시만 보인다(CSS motion-reduce).
const mountedPulse = attention.value.pulse // 벨이 다시 그려질 때 지난 움직임을 되풀이하지 않는다
const popKey = computed(() => attention.value.pulse)
const isRinging = computed(() => popKey.value > Math.max(mountedPulse, attention.value.quietPulse))
const hasUnseen = computed(() => attention.value.hasUnseen)

// 알림 창을 열어 뒀거나 알림 목록 화면에 있으면 도착한 알림을 이미 보고 있는 것이다. 다른 탭을 보고 있었다면
// 못 본 것이라 남겨 두고, 이 탭으로 돌아왔을 때 한 번 움직인 뒤(visibilityChanged) 본 것으로 친다.
function noteIfViewing() {
  if (!document.hidden && (open.value || route.path === '/notifications')) noteArrivalSeen()
}
watch(arrivalSeq, noteIfViewing)
document.addEventListener('visibilitychange', noteIfViewing)
onBeforeUnmount(() => document.removeEventListener('visibilitychange', noteIfViewing))
watch(
  () => route.path,
  (path) => {
    if (path === '/notifications') acknowledgeArrivals()
  },
  { immediate: true },
)
</script>

<template>
  <div ref="root" class="relative">
    <BaseTooltip v-slot="{ describedby }" text="알림">
      <button
        ref="button"
        type="button"
        :class="
          cn(
            'relative flex size-11 items-center justify-center rounded-full transition-colors duration-fast ease-out-soft',
            hasUnseen
              ? 'bg-danger-50 text-danger-600 ring-2 ring-danger-600 ring-inset'
              : 'text-text hover:bg-neutral-100',
          )
        "
        :aria-label="unreadCount > 0 ? `알림, 안 읽은 알림 ${unreadCount}개` : '알림'"
        :aria-describedby="describedby"
        :aria-expanded="open"
        @click="toggle"
      >
        <NotificationBellFace :badge="badge" :pop-key="popKey" :is-ringing="isRinging" />
      </button>
    </BaseTooltip>
    <Transition name="drop">
      <NotificationPanel
        v-if="open"
        class="absolute top-full right-0 z-header mt-2 w-95 max-md:fixed max-md:inset-x-4 max-md:top-14 max-md:w-auto"
        :items="items"
        :unread-count="unreadCount"
        :has-error="hasError"
        :is-marking-all="isMarkingAll"
        @open="onOpen"
        @read-all="markAllRead"
        @view-all="viewAll"
        @retry="refresh"
      />
    </Transition>
  </div>
</template>
