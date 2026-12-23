<script setup lang="ts">
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import {
  TABLE_BOX,
  TABLE_HEAD,
  TABLE_ROW,
  TABLE_TITLE,
  USER_COLUMN,
} from '@/features/admin/adminTable'
import { joinedAt, roleLabel } from '@/features/admin/adminUserText'
import { accountLabel } from '@/utils/accountLabel'
import type { AdminUser } from '@/types/admin'
import { cn } from '@/utils/cn'

// A-04 회원 표: 이름(공개 프로필 링크)·아이디(구글 회원은 "구글 계정")·권한과 그 옆 작은 "멘토 지정"/"멘토 해제"·가입일.
// 운영자 줄은 바꿀 수 없어 글자 버튼이 없다.
interface Props {
  users: AdminUser[]
  isChanging: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'change', user: AdminUser): void }>()
</script>

<template>
  <div :class="TABLE_BOX">
    <div :class="TABLE_HEAD" aria-hidden="true">
      <span class="min-w-0 flex-1">이름</span>
      <span :class="USER_COLUMN.account">아이디</span>
      <span :class="USER_COLUMN.role">권한</span>
      <span :class="USER_COLUMN.joined">가입일</span>
    </div>
    <ul class="flex flex-col divide-y divide-line-soft">
      <li v-for="user in users" :key="user.id" :class="TABLE_ROW">
        <p :class="TABLE_TITLE">
          <RouterLink
            class="text-body-md font-semibold break-words text-ink no-underline hover:text-primary-600"
            :to="{ name: 'UserProfile', params: { id: user.id } }"
          >
            {{ user.nickname }}
          </RouterLink>
        </p>
        <p :class="cn('break-all text-ink-soft', USER_COLUMN.account)">
          {{ accountLabel(user.loginId) }}
        </p>
        <p :class="cn('flex items-center gap-3', USER_COLUMN.role)">
          <span :class="user.role === 'USER' ? '' : 'font-semibold'">{{
            roleLabel(user.role)
          }}</span>
          <BaseTextButton
            v-if="user.role !== 'ADMIN'"
            size="sm"
            tone="muted"
            :disabled="isChanging"
            :aria-label="`${user.nickname} ${user.role === 'MENTOR' ? '멘토 해제' : '멘토 지정'}`"
            @click="$emit('change', user)"
            >{{ user.role === 'MENTOR' ? '멘토 해제' : '멘토 지정' }}</BaseTextButton
          >
        </p>
        <p :class="cn('text-ink-soft tabular-nums', USER_COLUMN.joined)">
          <span class="lg:hidden">가입 </span>{{ joinedAt(user.createdAt) }}
        </p>
      </li>
    </ul>
  </div>
</template>
