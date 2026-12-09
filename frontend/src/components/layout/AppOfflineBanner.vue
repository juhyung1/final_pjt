<script setup lang="ts">
import { useOnlineStatus } from '@/composables/useOnlineStatus'

// 브라우저가 오프라인이면 화면 맨 위에 안내 띠를 보인다. 다시 연결되면(online 이벤트) 사라진다.
const { isOnline } = useOnlineStatus()
</script>

<template>
  <Transition name="drop">
    <p
      v-if="!isOnline"
      class="fixed inset-x-0 top-0 z-toast bg-ink px-4 py-2 text-center text-sm font-semibold text-white print:hidden"
      role="status"
    >
      인터넷 연결이 끊겼어요
    </p>
  </Transition>
</template>
