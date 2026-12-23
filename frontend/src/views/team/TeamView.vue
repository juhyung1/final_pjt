<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePlusButton from '@/components/common/BasePlusButton.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadError from '@/components/record/LoadError.vue'
import TeamInfoCard from '@/components/team/TeamInfoCard.vue'
import TeamInviteButton from '@/components/team/TeamInviteButton.vue'
import TeamSetup from '@/components/team/TeamSetup.vue'
import TeamSharedItem from '@/components/team/TeamSharedItem.vue'
import { useTeamPage } from '@/features/team/composables/useTeamPage'
import { teamErrorMessage } from '@/api/teams'

// S-30 팀 (JL11, 회원). 팀이 없으면 팀 만들기·합류를 보이고, 있으면 팀 정보와 팀에 공유된 작업·피드백을 보인다.
// 상태와 요청은 useTeamPage 가 맡고 이 파일은 화면을 조립한다.
const page = useTeamPage()

const SHARED_NOTICE =
  '팀원에게는 한 일·날짜·종류·역량 태그만 보여요. 체크아웃과 결과물 링크는 보이지 않아요.'

// 피드백 채택 알림(`/team#shared-{경험 id}`)으로 왔는데 지금 팀이 없으면(팀이 지워졌거나 내가 나갔다) 이유를 한 줄로 알린다.
const route = useRoute()
const showAdoptGone = computed(
  () =>
    route.hash.startsWith('#shared-') &&
    !page.loading.value &&
    !page.loadError.value &&
    !page.team.value,
)
</script>

<template>
  <div class="flex w-full flex-col gap-5">
    <BasePageHeader title="내 팀">
      <template v-if="page.team.value || page.loading.value" #default>
        <TeamInviteButton v-if="page.team.value" :invite-code="page.team.value.inviteCode" />
        <!-- 불러오는 동안에도 버튼 자리를 지킨다: 팀이 있으면 그대로 켜지고, 없으면 사라진다. -->
        <BasePlusButton v-else label="팀원 초대" disabled />
      </template>
    </BasePageHeader>

    <p
      v-if="showAdoptGone"
      class="rounded-row bg-primary-50 px-4 py-3 text-sm font-medium text-primary-800"
      role="status"
    >
      내 피드백이 채택됐어요. 이 팀은 더 이상 없어서 기록을 볼 수 없어요.
    </p>

    <BaseSkeletonArea
      v-if="page.loading.value"
      class="flex flex-col gap-6 lg:flex-row-reverse lg:items-start"
    >
      <BaseSkeleton shape="block" size-class="h-48 lg:w-60 lg:shrink-0" />
      <div class="flex min-w-0 flex-1 flex-col gap-3">
        <h2 class="text-body-md font-semibold text-ink">공유된 기록</h2>
        <p class="text-xs text-ink-muted">{{ SHARED_NOTICE }}</p>
        <!-- 공유된 기록 한 줄(테두리 없는 줄)의 높이 -->
        <BaseSkeleton size-class="h-44 w-full md:h-42.5" />
      </div>
    </BaseSkeletonArea>

    <LoadError
      v-else-if="page.loadError.value"
      :message="teamErrorMessage(page.loadError.value)"
      :request-id="page.loadError.value.requestId"
    >
      <BaseButton variant="secondary" @click="page.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="!page.team.value">
      <TeamSetup @joined="page.onJoined" />
    </template>

    <div v-else class="flex flex-col gap-6 lg:flex-row-reverse lg:items-start">
      <TeamInfoCard class="lg:w-60 lg:shrink-0" :team="page.team.value" @left="page.onLeft" />

      <section class="flex min-w-0 flex-1 flex-col gap-3" aria-labelledby="shared-title">
        <h2 id="shared-title" class="text-body-md font-semibold text-ink">
          공유된 기록 {{ page.shareTotal.value }}
        </h2>
        <p class="text-xs text-ink-muted">{{ SHARED_NOTICE }}</p>

        <LoadError
          v-if="page.sharesError.value"
          :message="page.sharesError.value.message"
          :request-id="page.sharesError.value.requestId"
        >
          <BaseButton variant="secondary" size="sm" @click="page.loadShares">다시 시도</BaseButton>
        </LoadError>

        <BaseEmpty
          v-else-if="!page.sharesLoading.value && page.shares.value.length === 0"
          message="아직 공유된 기록이 없어요. 내 경험 기록에서 팀에 공유해 보세요."
        >
          <RouterLink
            class="text-sm font-semibold text-primary-600"
            :to="{ name: 'ExperienceList' }"
          >
            경험 기록으로 가기
          </RouterLink>
        </BaseEmpty>

        <ul v-if="page.shares.value.length" class="divide-y divide-line-soft">
          <TeamSharedItem
            v-for="share in page.shares.value"
            :key="share.experienceId"
            :share="share"
            @count-changed="page.onCountChanged"
          />
        </ul>

        <BaseSkeletonList
          v-if="page.sharesLoading.value"
          :count="2"
          item-class="h-40"
          gap-class="gap-3"
        />
        <BaseButton
          v-else-if="page.hasMore.value && !page.sharesError.value"
          variant="secondary"
          size="sm"
          @click="page.loadShares"
        >
          더 보기
        </BaseButton>
      </section>
    </div>
  </div>
</template>
