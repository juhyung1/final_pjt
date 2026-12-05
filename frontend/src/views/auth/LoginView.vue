<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { useLoginForm } from '@/features/account/composables/useLoginForm'

// S-01 로그인. 제출·이동 규칙은 useLoginForm 이 맡고 이 파일은 화면을 조립한다.
const { form, submitting, formError, fieldErrors, useMock, justRegistered, submit } = useLoginForm()
</script>

<template>
  <div class="mx-auto w-full max-w-100">
    <BaseCard title="로그인">
      <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
        <BaseInput
          v-model="form.loginId"
          label="아이디"
          autocomplete="username"
          required
          :error="fieldErrors.loginId"
        />
        <BaseInput
          v-model="form.password"
          label="비밀번호"
          type="password"
          autocomplete="current-password"
          required
          :error="fieldErrors.password"
        />
        <p v-if="formError" class="text-body-sm text-danger-ink" role="alert">{{ formError }}</p>
        <p v-if="justRegistered" class="text-body-sm text-ink-soft">
          가입이 완료됐어요. 로그인해 주세요.
        </p>
        <BaseButton type="submit" block :loading="submitting">로그인</BaseButton>
        <p v-if="useMock" class="text-body-sm text-ink-muted">
          mock 모드: 아무 아이디나 되고, <code>admin</code>이면 운영자로 로그인돼요.
        </p>
        <RouterLink class="text-body-sm font-semibold text-primary" to="/signup"
          >회원가입</RouterLink
        >
      </form>
    </BaseCard>
  </div>
</template>
