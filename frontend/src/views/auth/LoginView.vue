<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'
import AuthCardHeader from '@/features/account/components/AuthCardHeader.vue'
import GoogleLoginButton from '@/features/account/components/GoogleLoginButton.vue'
import { useGoogleLoginNotice } from '@/features/account/composables/useGoogleLoginNotice'
import { useLoginForm } from '@/features/account/composables/useLoginForm'
import { cn } from '@/utils/cn'
import { authLocation, isMemberPath } from '@/utils/lockedPage'

// S-01 로그인: 첫 화면과 같은 바탕에 가운데 카드(meta.layout 'auth', 상단 메뉴 없음). 예전의 왼쪽 브랜드 면은 쓰지 않는다. 실패하면 비밀번호 칸이 빨갛게 되고 그 아래에 문구가 붙는다(S-01 · 로그인 실패).
// 제출·이동 규칙은 useLoginForm 이 맡고 이 파일은 화면을 조립한다.
const { form, submitting, formError, fieldErrors, useMock, justRegistered, onBlur, submit } =
  useLoginForm()
// 구글 로그인(12/21): 제목 바로 아래에 구글 버튼, "또는" 다음에 이메일·비밀번호 폼. 구글에서 돌아온 결과(취소·오류)는 버튼 위 안내로 보인다.
// 구글 버튼만 눈에 띄도록 로그인 버튼은 secondary 다.
const { notice: googleNotice } = useGoogleLoginNotice()
// 가입 화면으로 갈 때도 돌아올 곳(?redirect=)을 이어 준다. 같은 사이트 경로만 통과한다(authLocation).
const route = useRoute()
const signupTo = computed(() => authLocation('signup', route.query.redirect))
// 로그인이 필요한 화면에서 넘어왔을 때만 이유를 알린다. 누구나 보는 화면에서 로그인을 누른 경우에는 보이지 않는다.
const router = useRouter()
const cameFromLocked = computed(() =>
  isMemberPath(route.query.redirect, (path) => router.resolve(path).meta),
)
</script>

<template>
  <BaseCard class="w-full max-w-120">
    <form class="flex w-full flex-col gap-5.5" novalidate @submit.prevent="submit">
      <AuthCardHeader
        eyebrow="Log in"
        title="다시 오신 걸 환영해요"
        :description="cameFromLocked && !justRegistered ? '로그인하면 볼 수 있어요' : ''"
      />
      <p
        v-if="googleNotice"
        :class="cn('text-sm', googleNotice.tone === 'error' ? 'text-danger-600' : 'text-ink-soft')"
        :role="googleNotice.tone === 'error' ? 'alert' : 'status'"
      >
        {{ googleNotice.message }}
      </p>
      <GoogleLoginButton />
      <div class="flex items-center gap-3 text-xs text-text-muted" aria-hidden="true">
        <span class="h-px flex-1 bg-line" />또는<span class="h-px flex-1 bg-line" />
      </div>
      <BaseInput
        v-model="form.loginId"
        label="이메일 또는 아이디"
        autocomplete="username"
        autocapitalize="none"
        spellcheck="false"
        enterkeyhint="next"
        placeholder="이메일 (예전에 만든 아이디도 돼요)"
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
      <RouterLink class="-mt-3 self-end text-sm font-bold text-primary-600" to="/find-password"
        >비밀번호 찾기</RouterLink
      >
      <p v-if="justRegistered" class="text-sm text-ink-soft" role="status">
        가입이 완료됐어요. 로그인해 주세요.
      </p>
      <BaseButton
        type="submit"
        variant="secondary"
        block
        :loading="submitting"
        loading-text="로그인 중…"
        >로그인</BaseButton
      >
      <p class="flex gap-1.5 text-sm text-text-muted">
        계정이 없나요?
        <RouterLink class="font-bold text-primary-600" :to="signupTo">회원가입</RouterLink>
      </p>
      <div>
        <BaseButton to="/welcome" variant="plain">‹ 처음 화면으로</BaseButton>
      </div>
      <p v-if="useMock" class="text-sm text-ink-muted">
        mock 모드: 아무 아이디나 되고, <code>admin</code>이면 운영자로 로그인돼요.
      </p>
    </form>
  </BaseCard>
</template>
