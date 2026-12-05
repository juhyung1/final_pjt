<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import AccountSection from '@/features/account/components/AccountSection.vue'
import InterestRolesSection from '@/features/account/components/InterestRolesSection.vue'
import ProfileSection from '@/features/account/components/ProfileSection.vue'
import WithdrawModal from '@/features/account/components/WithdrawModal.vue'
import { useMyPage } from '@/features/account/composables/useMyPage'

// S-03 마이페이지. 불러오기·저장·탈퇴는 useMyPage 가 맡고 이 파일은 화면을 조립한다.
const page = useMyPage()
const { account, profile, showWithdrawal, password } = page
</script>

<template>
  <section class="flex max-w-128 flex-col gap-4">
    <BasePageHeader title="마이페이지" />
    <RouterLink
      class="inline-flex min-h-10 items-center text-body-sm font-medium text-primary"
      :to="{ name: 'Team' }"
    >
      내 팀 보기 →
    </RouterLink>
    <p v-if="page.error.value" class="text-body-sm text-danger-ink" role="alert">
      {{ page.error.value }}
    </p>
    <p v-if="page.message.value" class="text-body-sm text-success-ink" role="status">
      {{ page.message.value }}
    </p>
    <AccountSection v-model="account" :loaded="page.accountLoaded.value" @save="page.saveAccount" />
    <ProfileSection
      v-model="profile"
      :loaded="page.profileLoaded.value"
      :legacy-goal="page.legacyGoal.value"
      @save="page.saveProfile"
    />
    <InterestRolesSection
      v-model="account.jobRoleIds"
      :roles="page.roles.value"
      :loaded="page.accountLoaded.value && page.rolesLoaded.value"
      @save="page.saveRoles"
    />
    <div class="flex gap-2">
      <BaseButton variant="secondary" @click="page.logout">로그아웃</BaseButton>
      <BaseButton variant="danger" @click="showWithdrawal = true">회원 탈퇴</BaseButton>
    </div>
    <WithdrawModal
      v-model="showWithdrawal"
      v-model:password="password"
      :withdrawing="page.withdrawing.value"
      :error="page.error.value"
      @confirm="page.withdraw"
      @cancel="page.cancelWithdrawal"
    />
  </section>
</template>
