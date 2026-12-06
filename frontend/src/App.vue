<script setup lang="ts">
import { watch } from 'vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import { useNotifications } from '@/features/notification/composables/useNotifications'
import { useAuthStore } from '@/stores/auth'

// 로그아웃·다른 계정 로그인 때 이전 계정의 알림을 비운다. 벨은 로그아웃하면 사라져서 거기서는 못 한다.
// sync 로 돌려 벨의 watcher(폴링 시작)보다 먼저 비운다.
const auth = useAuthStore()
const { resetNotifications } = useNotifications()
watch(() => auth.user?.id, resetNotifications, { flush: 'sync' })
</script>

<template>
  <AppLayout />
</template>
