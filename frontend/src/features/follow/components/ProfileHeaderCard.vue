<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseNumberRoll from '@/components/common/BaseNumberRoll.vue'
import type { PublicProfile } from '@/types/user'
import FollowButton from './FollowButton.vue'

// 공개 프로필 위쪽 카드(Figma S-04): 동그란 사진 자리, 닉네임(28), 팔로워·팔로잉 수, 오른쪽 팔로우 버튼.
// 내 프로필(me)이면 버튼을 숨긴다. 사진은 서버에 없어 연한 파랑 원이다.
interface Props {
  profile: PublicProfile
  pending: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'toggle'): void }>()
</script>

<template>
  <BaseCard radius="lg" padding="md" class="flex-row! items-center gap-5!">
    <span class="size-18 shrink-0 rounded-full bg-primary-50" aria-hidden="true" />
    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
      <h1 class="font-heading text-2xl wrap-anywhere text-ink">{{ profile.nickname }}</h1>
      <p class="flex gap-4 text-label font-bold text-ink-soft">
        <span>팔로워 <BaseNumberRoll :value="profile.followerCount ?? 0" /></span>
        <span>팔로잉 <BaseNumberRoll :value="profile.followingCount ?? 0" /></span>
      </p>
    </div>
    <FollowButton
      v-if="!profile.me"
      :following="Boolean(profile.following)"
      :pending="pending"
      @toggle="$emit('toggle')"
    />
  </BaseCard>
</template>
