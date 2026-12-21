<script setup lang="ts">
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import AccountActionsCard from '@/features/account/components/AccountActionsCard.vue'
import AccountSection from '@/features/account/components/AccountSection.vue'
import ActivitySummaryCard from '@/features/account/components/ActivitySummaryCard.vue'
import InterestRolesSection from '@/features/account/components/InterestRolesSection.vue'
import MentorApplicationCard from '@/features/account/components/MentorApplicationCard.vue'
import LearningStageCard from '@/features/account/components/LearningStageCard.vue'
import ProfileSection from '@/features/account/components/ProfileSection.vue'
import WithdrawCard from '@/features/account/components/WithdrawCard.vue'
import { useActivitySummary } from '@/features/account/composables/useActivitySummary'
import { useMyPage } from '@/features/account/composables/useMyPage'

// S-03 마이페이지: 왼쪽 열(학습 단계·내 정보·실험 제약)과 오른쪽 열(활동 요약·관심 직무·계정·탈퇴 확인).
// 불러오기·저장·탈퇴는 useMyPage 가 맡고 이 파일은 화면을 조립한다.
const page = useMyPage()
const { summary } = useActivitySummary()
const { account, profile, showWithdrawal, password } = page
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-2">
      <BasePageHeader
        title="마이페이지"
        description="내 정보와 실험 제약, 관심 직무를 관리해요."
      />
      <RouterLink
        class="self-start text-label font-bold text-primary-600"
        :to="{ name: 'UserProfile', params: { id: String(page.userId.value) } }"
      >
        내 공개 프로필 보기 →
      </RouterLink>
      <AiQuotaNotice />
    </div>
    <p v-if="page.error.value && !showWithdrawal" class="text-sm text-danger-ink" role="alert">
      {{ page.error.value }}
    </p>
    <div class="grid items-start gap-6 lg:grid-cols-2">
      <div class="flex min-w-0 flex-col gap-6">
        <LearningStageCard
          :stage="account.learningStage"
          :loaded="page.accountLoaded.value"
          @change="page.changeStage"
        />
        <AccountSection
          v-model="account"
          :loaded="page.accountLoaded.value"
          :saved="page.savedSection.value === 'account'"
          :saving="page.savingSection.value === 'account'"
          :nickname-error="page.nicknameError.value"
          @save="page.saveAccount"
        />
        <ProfileSection
          v-model="profile"
          :loaded="page.profileLoaded.value"
          :legacy-goal="page.legacyGoal.value"
          :saved="page.savedSection.value === 'profile'"
          :saving="page.savingSection.value === 'profile'"
          @save="page.saveProfile"
        />
      </div>
      <div class="flex min-w-0 flex-col gap-6">
        <ActivitySummaryCard :summary="summary" />
        <InterestRolesSection
          v-model="account.jobRoleIds"
          :roles="page.roles.value"
          :loaded="page.accountLoaded.value && page.rolesLoaded.value"
          :saved="page.savedSection.value === 'roles'"
          :saving="page.savingSection.value === 'roles'"
          @save="page.saveRoles"
        />
        <MentorApplicationCard />
        <AccountActionsCard
          :logging-out="page.loggingOut.value"
          @logout="page.logout"
          @withdraw="showWithdrawal = true"
        />
        <WithdrawCard
          v-if="showWithdrawal"
          v-model:password="password"
          :withdrawing="page.withdrawing.value"
          :error="page.error.value"
          @confirm="page.withdraw"
          @cancel="page.cancelWithdrawal"
        />
      </div>
    </div>
  </div>
</template>
