<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import { useLogout } from '@/features/account/composables/useLogout'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/common/BaseButton.vue'
import AccountInitial from './AccountInitial.vue'
import { mobileMenuItemClass } from './mobileMenuItem'
import { ACCOUNT_ITEMS, SETTINGS_ITEM } from './navMenus'

// 모바일 전체 메뉴의 아래 구역: 내 계정 이동·로그아웃(회원) 또는 로그인·회원가입(비회원).
const auth = useAuthStore()
const route = useRoute()
const { loggingOut, logout } = useLogout()
defineEmits<{ (e: 'close'): void }>()
</script>

<template>
  <div v-if="auth.isLoggedIn" class="flex flex-col border-t border-border pt-3">
    <p class="flex items-center gap-3 px-4 pb-2 text-sm font-semibold text-text">
      <AccountInitial :name="auth.user?.nickname" />
      <span class="min-w-0 truncate">{{ auth.user?.nickname }}</span>
    </p>
    <RouterLink
      v-for="item in [...ACCOUNT_ITEMS, SETTINGS_ITEM]"
      :key="item.to"
      :to="item.to"
      :class="mobileMenuItemClass(route.path === item.to)"
      @click="$emit('close')"
    >
      {{ item.title }}
    </RouterLink>
    <BaseButton
      variant="secondary"
      class="mt-2"
      block
      :loading="loggingOut"
      loading-text="로그아웃 중"
      @click="logout"
    >
      로그아웃
    </BaseButton>
  </div>
  <div v-else class="flex gap-2 border-t border-border pt-3">
    <BaseButton to="/login" variant="secondary" class="flex-1">로그인</BaseButton>
    <BaseButton to="/signup" class="flex-1">회원가입</BaseButton>
  </div>
</template>
