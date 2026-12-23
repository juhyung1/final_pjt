<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import { usePublicProfile } from '@/features/account/composables/usePublicProfile'
import FollowListPanel from '@/features/follow/components/FollowListPanel.vue'
import ProfileActivityCard from '@/features/follow/components/ProfileActivityCard.vue'
import ProfileHeaderCard from '@/features/follow/components/ProfileHeaderCard.vue'
import { useFollowButton } from '@/features/follow/composables/useFollowButton'
import { useTeamInvite } from '@/features/team/composables/useTeamInvite'
import { useFollowList } from '@/features/follow/composables/useFollowList'

// S-04 공개 프로필: 위에 이름·멘토·관심 직무·팔로워와 팀 초대·팔로우 버튼, 아래 왼쪽 공개 활동, 오른쪽 팔로워/팔로잉 목록.
// 불러오기는 usePublicProfile, 팔로우 버튼은 useFollowButton, 목록은 useFollowList 가 맡는다.
const router = useRouter()
const { profile, error, refreshFollow } = usePublicProfile()
const list = useFollowList(computed(() => profile.value?.id ?? null))
// 팔로워·팔로잉 탭을 바꾸면 목록을 비우고 다시 읽어 문서가 짧아진다. 그동안 스크롤 자리를 지킨다.
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), () => list.kind.value)
const team = useTeamInvite(profile)
const follow = useFollowButton(profile, () => {
  void refreshFollow()
  void list.reload()
})

// 이전 화면이 이 사이트 안에 없으면(주소로 바로 들어옴) 커뮤니티로 간다.
function back() {
  if (window.history.state?.back) router.back()
  else void router.push('/community')
}
</script>

<template>
  <section ref="screen" class="flex flex-col gap-6" :style="holdStyle">
    <div><BaseButton variant="ghost" size="sm" @click="back">‹ 이전</BaseButton></div>
    <BaseEmpty v-if="error" title="찾을 수 없어요" :message="error" />
    <template v-else-if="profile">
      <ProfileHeaderCard
        :profile="profile"
        :pending="follow.pending.value"
        :can-invite="team.canInvite.value"
        :invited="team.isInvited.value"
        :inviting="team.pending.value"
        @toggle="follow.toggle"
        @invite="team.invite"
      />
      <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
        <ProfileActivityCard :activities="profile.activities ?? []" />
        <FollowListPanel
          v-model="list.kind.value"
          :items="list.items.value"
          :follower-count="profile.followerCount ?? 0"
          :following-count="profile.followingCount ?? 0"
          :loading="list.loading.value"
          :error="list.error.value"
          :has-more="list.hasMore.value"
          @more="list.loadMore"
        />
      </div>
    </template>
    <BaseSkeletonArea v-else class="flex flex-col gap-6">
      <div class="flex flex-wrap items-center gap-x-5 gap-y-4 border-b border-line pb-6">
        <BaseSkeleton size-class="size-18 rounded-full" />
        <div class="flex h-25 min-w-0 flex-1 basis-48 flex-col justify-center gap-2">
          <BaseSkeleton size-class="h-7 w-32" />
          <BaseSkeleton size-class="h-5 w-40" />
          <BaseSkeleton size-class="h-5 w-32" />
        </div>
        <BaseSkeleton size-class="h-11 w-28" />
      </div>
      <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
        <BaseSkeleton shape="block" size-class="h-76 lg:min-w-0 lg:flex-1" />
        <BaseSkeleton shape="block" size-class="h-47.5 lg:w-95 lg:shrink-0" />
      </div>
    </BaseSkeletonArea>
  </section>
</template>
