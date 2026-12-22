<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import ActivitySummaryCard from '@/features/account/components/ActivitySummaryCard.vue'
import InterestRolesSection from '@/features/account/components/InterestRolesSection.vue'
import LearningStageCard from '@/features/account/components/LearningStageCard.vue'
import MentorApplicationCard from '@/features/account/components/MentorApplicationCard.vue'
import ProfileSection from '@/features/account/components/ProfileSection.vue'
import RecordBackupCard from '@/features/account/components/RecordBackupCard.vue'
import { useActivitySummary } from '@/features/account/composables/useActivitySummary'
import { useMyPage } from '@/features/account/composables/useMyPage'

// S-03 마이페이지: 활동 요약·학습 단계·관심 직무·실험 제약·멘토 신청·기록 백업.
// 왼쪽 목록(SectionSidebar)에서 고른 항목(?tab=)만 한 블록에 보인다(12/22). 개인정보·비밀번호·계정·탈퇴는 설정(SettingsView)에 있다.
const route = useRoute()
const page = useMyPage()
const { summary } = useActivitySummary()
const { account, profile } = page
const TABS = ['stage', 'roles', 'limits', 'mentor', 'backup']
const tab = computed(() => {
  // 예전 알림 주소(/me#mentor-apply)로 들어와도 멘토 신청을 연다
  if (route.hash === '#mentor-apply') return 'mentor'
  const value = String(route.query.tab ?? '')
  return TABS.includes(value) ? value : 'summary'
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader title="마이페이지">
      <RouterLink
        class="text-label font-bold text-primary-600"
        :to="{ name: 'UserProfile', params: { id: String(page.userId.value) } }"
      >
        내 공개 프로필 보기
      </RouterLink>
    </BasePageHeader>
    <p v-if="page.error.value" class="text-sm text-danger-ink" role="alert">
      {{ page.error.value }}
    </p>
    <template v-if="tab === 'summary'">
      <ActivitySummaryCard :summary="summary" />
      <AiQuotaNotice />
    </template>
    <LearningStageCard
      v-else-if="tab === 'stage'"
      :stage="account.learningStage"
      :loaded="page.accountLoaded.value"
      :saved="page.savedSection.value === 'account'"
      @change="page.changeStage"
    />
    <InterestRolesSection
      v-else-if="tab === 'roles'"
      v-model="account.jobRoleIds"
      :roles="page.roles.value"
      :loaded="page.accountLoaded.value && page.rolesLoaded.value"
      :saved="page.savedSection.value === 'roles'"
      :saving="page.savingSection.value === 'roles'"
      @save="page.saveRoles"
    />
    <ProfileSection
      v-else-if="tab === 'limits'"
      v-model="profile"
      :loaded="page.profileLoaded.value"
      :legacy-goal="page.legacyGoal.value"
      :saved="page.savedSection.value === 'profile'"
      :saving="page.savingSection.value === 'profile'"
      @save="page.saveProfile"
    />
    <MentorApplicationCard v-else-if="tab === 'mentor'" />
    <RecordBackupCard v-else />
  </div>
</template>
