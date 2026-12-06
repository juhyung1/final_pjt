<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { joinedAt } from '@/features/admin/adminUserText'
import type { AdminUser } from '@/types/admin'

// A-04 회원 표: 닉네임(공개 프로필 링크, 아이디·가입일은 작은 흐린 글씨)·현재 역할 칩(USER·MENTOR·ADMIN)과
// 오른쪽 "MENTOR 부여"/"회수" 버튼. 운영자 행은 변경할 수 없어 "-" 만 둔다.
interface Props {
  users: AdminUser[]
  isChanging: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'change', user: AdminUser): void }>()

const ROLE_TONE = { USER: 'neutral', MENTOR: 'success', ADMIN: 'dark' } as const
const roleTone = (role: string) => ROLE_TONE[role as keyof typeof ROLE_TONE] ?? 'neutral'
</script>

<template>
  <div class="overflow-hidden rounded-lg border border-line-card bg-surface">
    <div
      class="flex items-center border-b border-line-card bg-surface-soft px-5 py-3.5 text-xs font-semibold text-ink-soft"
      aria-hidden="true"
    >
      <span class="min-w-0 flex-1">닉네임</span>
      <span class="w-28 sm:w-40">현재 역할</span>
      <span class="w-28 sm:w-32"></span>
    </div>
    <ul class="flex flex-col divide-y divide-line-card">
      <li v-for="user in users" :key="user.id" class="flex items-center px-5 py-3.5">
        <div class="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-3">
          <RouterLink
            class="truncate text-body-md font-semibold text-primary-600 no-underline hover:underline"
            :to="{ name: 'UserProfile', params: { id: user.id } }"
          >
            {{ user.nickname }}
          </RouterLink>
          <span class="truncate text-xs text-text-muted">
            {{ user.loginId }} · 가입 {{ joinedAt(user.createdAt) }}
          </span>
        </div>
        <span class="w-28 sm:w-40">
          <BaseChip :tone="roleTone(user.role)" shape="pill">{{ user.role }}</BaseChip>
        </span>
        <span class="flex w-28 justify-end sm:w-32">
          <span v-if="user.role === 'ADMIN'" class="text-xs text-text-muted" aria-label="변경 불가">
            -
          </span>
          <BaseButton
            v-else
            size="sm"
            :variant="user.role === 'MENTOR' ? 'danger' : 'secondary'"
            :disabled="isChanging"
            @click="$emit('change', user)"
          >
            {{ user.role === 'MENTOR' ? '회수' : 'MENTOR 부여' }}
          </BaseButton>
        </span>
      </li>
    </ul>
  </div>
</template>
