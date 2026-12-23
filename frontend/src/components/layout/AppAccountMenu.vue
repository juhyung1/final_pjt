<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import AccountInitial from './AccountInitial.vue'
import AppDropdown from './AppDropdown.vue'
import { ACCOUNT_ITEMS } from './navMenus'

// 상단바 "내 계정"(목업 v2: 검정 원 + 이름 첫 글자)과 펼친 메뉴.
// Figma 에 펼친 메뉴 프레임이 없어 같은 드롭다운(AppDropdown) 스타일로 임시로 만들었다: 머리말(닉네임·아이디) · 마이페이지 · 로그아웃(설정은 상단바 톱니바퀴).
const auth = useAuthStore()
const router = useRouter()
const loggingOut = ref(false)

async function onLogout(close: () => void) {
  close()
  loggingOut.value = true
  try {
    await auth.logout()
  } finally {
    // 로그아웃 요청이 실패해도 auth.logout() 은 사용자 정보를 지운다. 보호된 화면이 남지 않게 항상 로그인으로 보낸다.
    loggingOut.value = false
    void router.replace('/login')
  }
}
</script>

<template>
  <AppDropdown
    :items="ACCOUNT_ITEMS"
    :label="`내 계정 메뉴, ${auth.user?.nickname ?? ''}`"
    align="right"
    trigger-class="flex size-11 items-center justify-center rounded-full transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
  >
    <AccountInitial :name="auth.user?.nickname" />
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
