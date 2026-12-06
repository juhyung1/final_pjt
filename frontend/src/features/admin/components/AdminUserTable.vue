<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { joinedAt, roleLabel } from '@/features/admin/adminUserText'
import type { AdminUser } from '@/types/admin'
import { cn } from '@/utils/cn'

// A-04 회원 표: 닉네임(공개 프로필 링크)·아이디·역할·가입일과 멘토 부여/회수 버튼. 운영자 행은 변경 불가로 둔다.
interface Props {
  users: AdminUser[]
  isChanging: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'change', user: AdminUser): void }>()

const CELL = 'border-b border-line p-3 text-left'
</script>

<template>
  <!-- 좁은 화면에서는 표만 옆으로 밀리게 한다(쪽 전체가 넘치지 않게). -->
  <div class="overflow-x-auto">
    <table class="w-full border-collapse">
      <thead>
        <tr>
          <th :class="CELL" scope="col">닉네임</th>
          <th :class="CELL" scope="col">아이디</th>
          <th :class="CELL" scope="col">역할</th>
          <th :class="CELL" scope="col">가입일</th>
          <th :class="CELL" scope="col"><span class="sr-only">권한 변경</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="user in users" :key="user.id">
          <td :class="CELL">
            <RouterLink
              class="text-primary-600"
              :to="{ name: 'UserProfile', params: { id: user.id } }"
            >
              {{ user.nickname }}
            </RouterLink>
          </td>
          <td :class="CELL">{{ user.loginId }}</td>
          <td :class="CELL">
            <span
              :class="
                cn(
                  'rounded-row border border-line px-2 py-0.5 text-sm',
                  user.role === 'MENTOR' && 'font-semibold',
                )
              "
            >
              {{ roleLabel(user.role) }}
            </span>
          </td>
          <td :class="CELL">{{ joinedAt(user.createdAt) }}</td>
          <td :class="CELL">
            <span v-if="user.role === 'ADMIN'" class="text-sm text-ink-muted">변경 불가</span>
            <BaseButton
              v-else
              size="sm"
              :variant="user.role === 'MENTOR' ? 'secondary' : 'primary'"
              :disabled="isChanging"
              @click="$emit('change', user)"
            >
              {{ user.role === 'MENTOR' ? '멘토 회수' : '멘토 부여' }}
            </BaseButton>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
