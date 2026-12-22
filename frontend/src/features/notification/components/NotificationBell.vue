<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseNumberRoll from '@/components/common/BaseNumberRoll.vue'
import BaseTooltip from '@/components/common/BaseTooltip.vue'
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
  isMarkingAll,
  arrivalSeq,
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

// 새 알림이 도착할 때마다(arrivalSeq) 종이 흔들리고 배지에 파문이 한 번 퍼진다(key 를 바꿔 요소를 새로 그림).
// 알림을 읽어 수가 줄거나 처음 읽어 올 때는 움직이지 않는다. 움직임 줄이기를 켠 사람에게는 둘 다 보이지 않는다(CSS motion-reduce).
const popKey = ref(0)
watch(arrivalSeq, () => (popKey.value += 1))
</script>

<template>
  <div ref="root" class="relative">
    <BaseTooltip v-slot="{ describedby }" text="알림">
      <button
        ref="button"
        type="button"
        class="relative flex size-11 items-center justify-center rounded-full text-text transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
        :aria-label="unreadCount > 0 ? `알림, 안 읽은 알림 ${unreadCount}개` : '알림'"
        :aria-describedby="describedby"
        :aria-expanded="open"
        @click="toggle"
      >
        <BaseIcon
          :key="`bell-${popKey}`"
          name="bell"
          :class="popKey > 0 && 'animate-bell-shake motion-reduce:animate-none'"
        />
        <!-- 배지는 처음 나타날 때만 살짝 커지고, 숫자가 바뀔 때는 숫자만 위로 굴러 바뀐다(BaseNumberRoll) -->
        <Transition enter-active-class="animate-pop">
          <span
            v-if="badge"
            class="absolute isolate top-0.5 left-5.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-white bg-danger-600 px-1.25 font-component text-micro leading-none font-semibold text-white"
            aria-hidden="true"
          >
            <BaseNumberRoll :value="badge" />
            <span
              v-if="popKey > 0"
              :key="`pulse-${popKey}`"
              class="pointer-events-none absolute inset-0 -z-10 animate-badge-pulse rounded-full bg-danger-600 motion-reduce:hidden"
              aria-hidden="true"
            />
          </span>
        </Transition>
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
