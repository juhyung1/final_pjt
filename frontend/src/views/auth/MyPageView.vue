<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import InterestRolesSection from '@/features/account/components/InterestRolesSection.vue'
import ProfileOverview from '@/features/account/components/ProfileOverview.vue'
import ProfileSection from '@/features/account/components/ProfileSection.vue'
import RecordBackupCard from '@/features/account/components/RecordBackupCard.vue'
import { useMyPage } from '@/features/account/composables/useMyPage'

// S-03 마이페이지: 활동 요약·관심 직무·실험 제약·기록 백업. 왼쪽 내 정보 상자와 밑줄 탭은 틀(AppLayout)이 그리고, 여기서는 고른 탭(?tab=)의 내용만 보인다.
// 개인정보·비밀번호·계정·탈퇴는 설정(SettingsView)에 있다.
const route = useRoute()
const page = useMyPage()
const { account, profile } = page
// 멘토 신청은 없앴다(12/23, 멘토는 운영자가 정한다). 예전 주소 ?tab=mentor 는 첫 탭을 연다.
const TITLES = { roles: '관심 직무', limits: '실험 제약', backup: '기록 백업' } as const
type Tab = keyof typeof TITLES
const isTab = (value: string): value is Tab => value in TITLES
const tab = computed(() => {
  const value = String(route.query.tab ?? '')
  return isTab(value) ? value : null
})
</script>

<template>
  <div class="flex flex-col gap-5">
    <BasePageHeader :title="tab ? TITLES[tab] : '활동 요약'" />
    <p v-if="page.error.value" class="text-sm text-danger-ink" role="alert">
      {{ page.error.value }}
    </p>
    <ProfileOverview v-if="!tab" :user-id="page.userId.value" />
    <InterestRolesSection
      v-else-if="tab === 'roles'"
      v-model="account.jobRoleIds"
      :roles="page.roles.value"
      :loaded="page.accountLoaded.value && page.rolesLoaded.value"
      :loading="!page.rolesLoaded.value && !page.error.value"
      :dirty="page.rolesDirty.value"
      :saving="page.savingSection.value === 'roles'"
      @save="page.saveRoles"
    />
    <ProfileSection
      v-else-if="tab === 'limits'"
      v-model="profile"
      :loaded="page.profileLoaded.value"
      :legacy-goal="page.legacyGoal.value"
      :dirty="page.profileDirty.value"
      :saving="page.savingSection.value === 'profile'"
      @save="page.saveProfile"
    />
    <RecordBackupCard v-else />
  </div>
</template>
