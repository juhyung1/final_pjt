<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import TeamInfoCard from '@/components/team/TeamInfoCard.vue'
import TeamSetup from '@/components/team/TeamSetup.vue'
import TeamSharedItem from '@/components/team/TeamSharedItem.vue'
import { useTeamPage } from '@/features/team/composables/useTeamPage'
import { teamErrorMessage } from '@/api/teams'

// S-30 팀 (JL11, 회원). 팀이 없으면 팀 만들기·합류를 보이고, 있으면 팀 정보와 팀에 공유된 작업·피드백을 보인다.
// 상태와 요청은 useTeamPage 가 맡고 이 파일은 화면을 조립한다.
const page = useTeamPage()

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
  <div class="mx-auto flex w-full max-w-180 flex-col gap-6">
    <BasePageHeader
      eyebrow="경험 기록 · 팀"
      title="내 팀"
      description="초대 코드로 모인 팀원과 경험 기록을 나누고 피드백을 주고받아요."
    />

    <p
      v-if="showAdoptGone"
      class="rounded-row bg-primary-50 px-4 py-3 text-sm font-medium text-primary-800"
      role="status"
    >
      내 피드백이 채택됐어요. 이 팀은 더 이상 없어서 기록을 볼 수 없어요.
    </p>

    <div v-if="page.loading.value" class="flex justify-center p-10"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="page.loadError.value"
      :message="teamErrorMessage(page.loadError.value)"
      :request-id="page.loadError.value.requestId"
    >
      <BaseButton variant="secondary" @click="page.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="!page.team.value">
      <p
        v-if="page.leftNotice.value"
        class="rounded-row bg-primary-50 px-4 py-3 text-sm font-medium text-primary-800"
        role="status"
      >
        {{ page.leftNotice.value }}
      </p>
      <TeamSetup @joined="page.onJoined" />
    </template>

    <template v-else>
      <TeamInfoCard :team="page.team.value" @left="page.onLeft" />

      <section class="flex flex-col gap-3" aria-labelledby="shared-title">
        <h2 id="shared-title" class="font-heading text-title-card text-ink">
          공유된 기록 {{ page.shareTotal.value }}
        </h2>
        <p class="text-label text-ink-soft">
          팀원에게는 한 일·날짜·종류·역량 태그만 보여요. 체크인과 결과물 링크는 보이지 않아요.
        </p>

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

        <ul v-if="page.shares.value.length" class="flex flex-col gap-3">
          <TeamSharedItem
            v-for="share in page.shares.value"
            :key="share.experienceId"
            :share="share"
            @count-changed="page.onCountChanged"
          />
        </ul>

        <div v-if="page.sharesLoading.value" class="flex justify-center p-10"><BaseSpinner /></div>
        <BaseButton
          v-else-if="page.hasMore.value && !page.sharesError.value"
          variant="secondary"
          size="sm"
          @click="page.loadShares"
        >
          더 보기
        </BaseButton>
      </section>
    </template>
  </div>
</template>
