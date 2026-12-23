<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import AccountActionsCard from '@/features/account/components/AccountActionsCard.vue'
import AccountSection from '@/features/account/components/AccountSection.vue'
import PasswordChangeCard from '@/features/account/components/PasswordChangeCard.vue'
import WithdrawModal from '@/features/account/components/WithdrawModal.vue'
import { useGoogleReauth } from '@/features/account/composables/useGoogleReauth'
import { useMyPage } from '@/features/account/composables/useMyPage'

// 설정(12/22, 마이페이지에서 나눔): 개인정보·비밀번호·계정 관리. 왼쪽 목록(SectionSidebar)에서 고른 항목(?tab=)만 한 블록에 보인다.
// 회원 탈퇴는 계정 관리 맨 아래의 작은 글자이고, 누르면 창이 뜬다(12/23).
const route = useRoute()
const router = useRouter()
const page = useMyPage()
const { account, password } = page
// 구글 가입 회원의 탈퇴 재인증: 구글에서 돌아오면 탈퇴 창을 바로 연다. 확인이 만료됐으면(REAUTH_REQUIRED) 다시 받게 한다.
const reauth = useGoogleReauth()
const withdrawOpen = ref(reauth.isReturning)
const tab = computed(() => route.query.tab)
watch(
  () => route.query.tab,
  (value) => {
    // 예전 주소(?tab=withdraw)는 계정 관리에서 창을 연 모습으로 보인다
    if (value !== 'withdraw') return
    withdrawOpen.value = true
    void router.replace({ query: { ...route.query, tab: 'account' } })
  },
  { immediate: true },
)
watch(withdrawOpen, (open) => {
  if (!open) page.cancelWithdrawal()
})

async function onWithdraw() {
  if ((await page.withdraw()) === 'REAUTH_REQUIRED') reauth.expire(page.error.value)
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader title="설정" />
    <p v-if="page.error.value && !withdrawOpen" class="text-sm text-danger-ink" role="alert">
      {{ page.error.value }}
    </p>
    <template v-if="tab === 'password'">
      <PasswordChangeCard v-if="page.accountLoaded.value && page.loginType.value === 'PASSWORD'" />
      <BaseCard v-else-if="page.accountLoaded.value" radius="lg" gap="md" title="비밀번호">
        <p class="text-label text-ink-soft">
          구글 계정으로 로그인하고 있어서 따로 바꿀 비밀번호가 없어요.
        </p>
      </BaseCard>
      <!-- 로그인 방식을 아직 모르는 동안: 제목과 상자는 보이고 안쪽만 자리를 잡는다. -->
      <BaseCard v-else-if="!page.error.value" radius="lg" gap="md" title="비밀번호">
        <BaseSkeletonArea><BaseSkeleton size-class="h-9" /></BaseSkeletonArea>
      </BaseCard>
    </template>
    <AccountActionsCard
      v-else-if="tab === 'account' || tab === 'withdraw'"
      :logging-out="page.loggingOut.value"
      @logout="page.logout"
      @withdraw="withdrawOpen = true"
    />
    <AccountSection
      v-else
      v-model="account"
      :loaded="page.accountLoaded.value"
      :email="page.email.value"
      :saved-nickname="page.savedNickname.value"
      :dirty="page.accountDirty.value"
      :saving="page.savingSection.value === 'account'"
      :nickname-error="page.nicknameError.value"
      @save="page.saveAccount"
    />
    <WithdrawModal
      v-model="withdrawOpen"
      v-model:password="password"
      :withdrawing="page.withdrawing.value"
      :error="page.error.value"
      :login-type="page.loginType.value"
      :is-reauthed="reauth.isReauthed.value"
      :notice="reauth.notice.value"
      @confirm="onWithdraw"
      @reauth="reauth.start"
    />
  </div>
</template>
