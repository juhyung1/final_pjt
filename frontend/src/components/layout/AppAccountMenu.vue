<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import AppDropdown from './AppDropdown.vue'
import { ACCOUNT_ITEMS } from './navMenus'

// 상단바 "내 계정"(Figma 245:3629: 프로필 원 28 + 닉네임 알약) 과 펼친 메뉴.
// Figma 에 펼친 메뉴 프레임이 없어 같은 드롭다운(AppDropdown) 스타일로 임시로 만들었다: 머리말(닉네임·아이디) · 이동 5개 · 로그아웃.
const auth = useAuthStore()
const router = useRouter()
const loggingOut = ref(false)

async function onLogout(close: () => void) {
  close()
  loggingOut.value = true
  try {
    await auth.logout()
  } finally {
    loggingOut.value = false
  }
  void router.replace('/login')
}
</script>

<template>
  <AppDropdown
    :items="ACCOUNT_ITEMS"
    label="내 계정 메뉴"
    align="right"
    trigger-class="flex min-h-11 items-center gap-2 rounded-full px-3 py-2 transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
  >
    <span class="size-7 rounded-full bg-primary-100" aria-hidden="true" />
    <span class="max-w-20 truncate font-component text-sm font-semibold text-text">{{
      auth.user?.nickname
    }}</span>
    <template #header>
      <div class="flex flex-col border-b border-border px-3 pt-1 pb-2">
        <span class="truncate font-component text-sm font-semibold text-text">{{
          auth.user?.nickname
        }}</span>
        <span class="text-xs text-text-muted">{{ auth.user?.loginId }}</span>
      </div>
    </template>
    <template #footer="{ close }">
      <button
        type="button"
        class="mt-1 flex items-center gap-2 rounded-md border-t border-border px-3 py-2 pt-3 text-left font-component text-sm font-semibold text-danger-600 transition-colors duration-fast ease-out-soft hover:bg-danger-50"
        :disabled="loggingOut"
        @click="onLogout(close)"
      >
        <BaseSpinner v-if="loggingOut" size="xs" label="로그아웃 중" />
        로그아웃
      </button>
    </template>
  </AppDropdown>
</template>
