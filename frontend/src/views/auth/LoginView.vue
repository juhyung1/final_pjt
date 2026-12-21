<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'
import AuthBrandPanel from '@/features/account/components/AuthBrandPanel.vue'
import GoogleLoginButton from '@/features/account/components/GoogleLoginButton.vue'
import { useGoogleLoginNotice } from '@/features/account/composables/useGoogleLoginNotice'
import { useLoginForm } from '@/features/account/composables/useLoginForm'
import { cn } from '@/utils/cn'

// S-01 로그인: 왼쪽 브랜드 면 + 오른쪽 폼. 실패하면 비밀번호 칸이 빨갛게 되고 그 아래에 문구가 붙는다(S-01 · 로그인 실패).
// 제출·이동 규칙은 useLoginForm 이 맡고 이 파일은 화면을 조립한다.
const { form, submitting, formError, fieldErrors, useMock, justRegistered, onBlur, submit } =
  useLoginForm()
// 구글 로그인(12/21): 폼 아래 "또는" 다음에 구글 버튼, 구글에서 돌아온 결과(취소·오류)는 폼 위 안내로 보인다.
const { notice: googleNotice } = useGoogleLoginNotice()
</script>

<template>
  <div class="flex flex-1 flex-col lg:flex-row">
    <AuthBrandPanel />
    <div class="flex-1 px-4 py-10 sm:px-8 lg:pt-32 lg:pl-44.75">
      <form class="flex w-full max-w-109.5 flex-col gap-5.5" novalidate @submit.prevent="submit">
        <div class="flex flex-col gap-5.5">
          <h1 class="font-heading text-hero text-ink">로그인</h1>
          <p class="text-title-sm text-ink-soft">저장한 기록을 다시 열고 탐색을 이어가세요.</p>
        </div>
        <p
          v-if="googleNotice"
          :class="
            cn('text-sm', googleNotice.tone === 'error' ? 'text-danger-600' : 'text-ink-soft')
          "
          :role="googleNotice.tone === 'error' ? 'alert' : 'status'"
        >
          {{ googleNotice.message }}
        </p>
        <BaseInput
          v-model="form.loginId"
          label="아이디"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          enterkeyhint="next"
          placeholder="아이디를 입력하세요"
          required
          :error="fieldErrors.loginId"
          @blur="onBlur('loginId')"
        />
        <BasePasswordInput
          v-model="form.password"
          label="비밀번호"
          autocomplete="current-password"
          enterkeyhint="go"
          placeholder="비밀번호 입력"
          required
          :error="fieldErrors.password || formError"
          @blur="onBlur('password')"
        />
        <p v-if="justRegistered" class="text-sm text-ink-soft" role="status">
          가입이 완료됐어요. 로그인해 주세요.
        </p>
        <BaseButton type="submit" block :loading="submitting" loading-text="로그인 중…"
          >로그인</BaseButton
        >
        <div class="flex items-center gap-3 text-xs text-text-muted" aria-hidden="true">
          <span class="h-px flex-1 bg-line" />또는<span class="h-px flex-1 bg-line" />
        </div>
        <GoogleLoginButton />
        <p class="flex gap-1.5 text-sm text-text-muted">
          계정이 없나요?
          <RouterLink class="font-bold text-primary-600" to="/signup">회원가입</RouterLink>
        </p>
        <div>
          <BaseButton to="/welcome" variant="plain">‹ 처음 화면으로</BaseButton>
        </div>
        <p v-if="useMock" class="text-sm text-ink-muted">
          mock 모드: 아무 아이디나 되고, <code>admin</code>이면 운영자로 로그인돼요.
        </p>
      </form>
    </div>
  </div>
</template>
