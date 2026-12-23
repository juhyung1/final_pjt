<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import AccountInitial from '@/components/layout/AccountInitial.vue'
import type { FollowListKind, FollowUser } from '@/types/follow'

// 공개 프로필 오른쪽 "팔로워 / 팔로잉" 목록(Figma S-04): 탭 둘, 사람 한 줄. 이름을 누르면 그 사람의 공개 프로필로 간다.
// 닉네임이 비어 있으면(탈퇴한 회원) 링크 없이 흐린 "탈퇴한 회원"으로 보인다. 목록은 20명씩 "더 보기"로 이어 읽는다.
interface Props {
  items: FollowUser[]
  followerCount: number
  followingCount: number
  loading: boolean
  error: string
  hasMore: boolean
}

const { followerCount, followingCount } = defineProps<Props>()
const kind = defineModel<FollowListKind>({ required: true })
defineEmits<{ (e: 'more'): void }>()

const tabs = computed(() => [
  { value: 'followers' as const, label: `팔로워 ${followerCount}` },
  { value: 'followings' as const, label: `팔로잉 ${followingCount}` },
])
</script>

<template>
  <BaseCard radius="lg" gap="md" class="w-full lg:w-95">
    <BaseToggleGroup v-model="kind" :options="tabs" label="팔로우 목록 종류" />
    <p v-if="error" class="text-label text-danger-600" role="alert">{{ error }}</p>
    <p v-else-if="!items.length && !loading" class="text-sm text-ink-muted">
      {{ kind === 'followers' ? '아직 팔로워가 없어요.' : '아직 팔로잉하는 회원이 없어요.' }}
    </p>
    <ul class="flex flex-col gap-3">
      <li v-for="user in items" :key="user.id" class="flex items-center gap-3">
        <RouterLink
          v-if="user.nickname"
          class="flex min-w-0 flex-1 items-center gap-2.5 text-sm text-ink no-underline hover:text-primary-600"
          :to="{ name: 'UserProfile', params: { id: String(user.id) } }"
        >
          <AccountInitial :name="user.nickname" class="size-7 text-xs" />
          <span class="truncate">{{ user.nickname }}</span>
        </RouterLink>
        <span v-else class="min-w-0 flex-1 text-sm text-ink-muted">탈퇴한 회원</span>
      </li>
    </ul>
    <div v-if="hasMore">
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="loading"
        loading-text="불러오는 중…"
        @click="$emit('more')"
        >더 보기</BaseButton
      >
    </div>
  </BaseCard>
</template>
