<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import AccountActionsCard from '@/features/account/components/AccountActionsCard.vue'
import AccountSection from '@/features/account/components/AccountSection.vue'
import PasswordChangeCard from '@/features/account/components/PasswordChangeCard.vue'
import WithdrawCard from '@/features/account/components/WithdrawCard.vue'
import { useGoogleReauth } from '@/features/account/composables/useGoogleReauth'
import { useMyPage } from '@/features/account/composables/useMyPage'

// 설정(12/22, 마이페이지에서 나눔): 개인정보·비밀번호·계정 관리·회원 탈퇴. 왼쪽 목록(SectionSidebar)에서 고른 항목(?tab=)만 한 블록에 보인다.
const route = useRoute()
const router = useRouter()
const page = useMyPage()
const { account, password } = page
// 구글 가입 회원의 탈퇴 재인증: 구글에서 돌아오면 회원 탈퇴를 바로 연다. 확인이 만료됐으면(REAUTH_REQUIRED) 다시 받게 한다.
const reauth = useGoogleReauth()
const tab = computed(() =>
  reauth.isReturning.value && !route.query.tab ? 'withdraw' : route.query.tab,
)
const isOther = computed(() => !['password', 'account', 'withdraw'].includes(String(tab.value)))

async function onWithdraw() {
  if ((await page.withdraw()) === 'REAUTH_REQUIRED') reauth.expire(page.error.value)
}
function onCancelWithdrawal() {
  page.cancelWithdrawal()
  void router.push({ name: 'Settings' })
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader title="설정" />
    <p v-if="page.error.value && tab !== 'withdraw'" class="text-sm text-danger-ink" role="alert">
      {{ page.error.value }}
    </p>
    <AccountSection
      v-if="isOther"
      v-model="account"
      :loaded="page.accountLoaded.value"
      :saved="page.savedSection.value === 'account'"
      :saving="page.savingSection.value === 'account'"
      :nickname-error="page.nicknameError.value"
      @save="page.saveAccount"
    />
    <template v-else-if="tab === 'password'">
      <PasswordChangeCard v-if="page.accountLoaded.value && page.loginType.value === 'PASSWORD'" />
      <BaseCard v-else-if="page.accountLoaded.value" radius="lg" gap="md" title="비밀번호">
        <p class="text-label text-ink-soft">
          구글 계정으로 로그인하고 있어서 따로 바꿀 비밀번호가 없어요.
        </p>
      </BaseCard>
    </template>
    <AccountActionsCard
      v-else-if="tab === 'account'"
      :logging-out="page.loggingOut.value"
      @logout="page.logout"
    />
    <WithdrawCard
      v-else
      v-model:password="password"
      :withdrawing="page.withdrawing.value"
      :error="page.error.value"
      :login-type="page.loginType.value"
      :is-reauthed="reauth.isReauthed.value"
      :notice="reauth.notice.value"
      @confirm="onWithdraw"
      @reauth="reauth.start"
      @cancel="onCancelWithdrawal"
    />
  </div>
</template>
