<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseNumberRoll from '@/components/common/BaseNumberRoll.vue'
import AccountInitial from '@/components/layout/AccountInitial.vue'
import type { PublicProfile } from '@/types/user'
import FollowButton from './FollowButton.vue'

// 공개 프로필 위쪽(목업 user-profile.html, 12/23): 상자 없이 이름 첫 글자 원 · 이름 · 멘토 표시 · 관심 직무 · 팔로워·팔로잉 수.
// 오른쪽에 "팀 초대"(내가 팀에 있을 때)와 "팔로우". 내 프로필(me)이면 버튼을 숨긴다.
interface Props {
  profile: PublicProfile
  pending: boolean
  canInvite: boolean
  invited: boolean
  inviting: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'toggle'): void; (e: 'invite'): void }>()
</script>

<template>
  <header class="flex flex-wrap items-center gap-x-5 gap-y-4 border-b border-line pb-6">
    <AccountInitial :name="profile.nickname" class="size-18 text-title-lg" />
    <div class="flex min-w-0 flex-1 basis-48 flex-col gap-1">
      <p v-if="profile.mentor" class="text-xs font-semibold text-primary-600">멘토</p>
      <h1 class="font-heading text-title-lg wrap-anywhere text-ink">{{ profile.nickname }}</h1>
      <p v-if="profile.interestRoles?.length" class="text-sm text-ink-soft">
        <span class="sr-only">관심 직무 </span>{{ profile.interestRoles.join(' · ') }}
      </p>
      <p class="flex gap-4 text-sm text-ink-soft">
        <span
          >팔로워
          <BaseNumberRoll class="font-semibold text-ink" :value="profile.followerCount ?? 0"
        /></span>
        <span
          >팔로잉
          <BaseNumberRoll class="font-semibold text-ink" :value="profile.followingCount ?? 0"
        /></span>
      </p>
    </div>
    <div v-if="!profile.me" class="flex flex-wrap gap-2">
      <BaseButton
        v-if="canInvite"
        variant="secondary"
        :loading="inviting"
        :disabled="invited"
        @click="$emit('invite')"
        >{{ invited ? '초대함' : '팀 초대' }}</BaseButton
      >
      <FollowButton
        :following="Boolean(profile.following)"
        :pending="pending"
        @toggle="$emit('toggle')"
      />
    </div>
  </header>
</template>
